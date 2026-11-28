"""
Importador de 30 medidores y 13 meses de consumo desde ConsumoElectricos/ (*.pdf y *.png)
hacia backend/simulador_trinidad.db (tablas medidores_ende e historico_ende_mensual).

Privacidad: NO almacena ni imprime nombres ni razones sociales de personas.
"""
import glob
import os
import re
import sys
from typing import Any, Dict, List, Optional, Tuple

import cv2
import numpy as np
import pdfplumber
from rapidocr_onnxruntime import RapidOCR

# Asegurar importación desde la raíz del proyecto
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from backend.database.connection import get_connection, init_db
from backend.services.tariff_engine import calcular_factura_ende_delbeni

CONSUMO_DIR = os.path.join(ROOT_DIR, "ConsumoElectricos")

MESES_ABREV = {
    "ENE": 1, "FEB": 2, "MAR": 3, "ABR": 4,
    "MAY": 5, "JUN": 6, "JUL": 7, "AGO": 8,
    "SEP": 9, "SET": 9, "OCT": 10, "NOV": 11, "DIC": 12,
}


def _to_float(val_str: str) -> float:
    return float(val_str.replace(",", "").strip())


def _parse_consumo_kwh(raw_str: str, lect_diff: Optional[float] = None) -> float:
    """
    Interpreta separadores de miles ('1,087', '1.087', '1 087') en Consumo Periodo.
    Usa la diferencia de lecturas (Lectura Actual - Lectura Anterior) para desambiguar si hace falta.
    """
    s = raw_str.strip().replace(" ", "")
    if re.fullmatch(r"\d{1,3}(?:[.,]\d{3})+", s):
        return float(s.replace(",", "").replace(".", ""))
    if "," in s and "." in s:
        if s.rfind(".") > s.rfind(","):
            return float(s.replace(",", ""))
        return float(s.replace(".", "").replace(",", "."))
    if "," in s:
        parts = s.split(",")
        if len(parts[-1]) == 3:
            return float(s.replace(",", ""))
        return float(s.replace(",", "."))
    if "." in s:
        parts = s.split(".")
        if len(parts[-1]) == 3 and lect_diff is not None and lect_diff >= 500:
            return float(s.replace(".", ""))
        return float(s)
    return float(s)


def extraer_datos_pdf(pdf_path: str) -> Dict[str, Any]:
    """Extrae metadatos anonimizados y montos exactos de una factura PDF de ENDE DELBENI."""
    with pdfplumber.open(pdf_path) as pdf:
        txt = "\n".join(page.extract_text() or "" for page in pdf.pages)

    cod_m = re.search(r"Cod\.\s*Cliente:\s*(\d+)", txt)
    per_m = re.search(r"Periodo\s*Facturado:\s*(\d{1,2})\s*/\s*(\d{4})", txt)
    med_m = re.search(r"Nro\.\s*Medidor:\s*(\S+)", txt)
    cat_m = re.search(r"Categor[ií]a:\s*(\S+)", txt)
    dir_m = re.search(r"Direcci[oó]n:\s*(.+?)(?:\s*Casa/Edif\.:|\n)", txt)
    lect_ant_m = re.search(r"Lectura\s*Anterior:\s*([\d,.]+)", txt)
    lect_act_m = re.search(r"Lectura\s*Actual:\s*([\d,.]+)", txt)
    mult_m = re.search(r"Multiplicador:\s*([\d,.]+)", txt)
    cons_m = re.search(r"Consumo\s*Periodo:\s*([\d.,\s]+?)(?:\s+Pr[oó]xima|\n|$)", txt)
    ener_m = re.search(r"VENTA\s+ENERGIA\s+([\d,]+\.\d+)", txt)
    alum_m = re.search(r"Tasa\s+por\s+Alumbrado\s+P[uú]blico\s+([\d,]+\.\d+)", txt)
    aseo_m = re.search(r"Tasa\s+Aseo\s+Urbano\s+([\d,]+\.\d+)", txt)
    tot_m = re.search(r"MONTO\s+TOTAL\s+A\s+PAGAR\s+Bs\.\s*([\d,]+\.\d+)", txt)

    if not (cod_m and per_m and med_m and cons_m and ener_m and tot_m):
        raise ValueError(f"No se pudieron extraer campos obligatorios del PDF: {pdf_path}")

    mes = int(per_m.group(1))
    anio = int(per_m.group(2))
    periodo = f"{mes:02d}/{anio}"

    cat_raw = (cat_m.group(1).strip().upper() if cat_m else "DOM")
    categoria = "Domiciliario" if cat_raw.startswith("DOM") else cat_raw

    zona = dir_m.group(1).strip() if dir_m else "Trinidad"
    zona = re.sub(r"\s+", " ", zona)

    lect_diff = None
    if lect_ant_m and lect_act_m:
        mult = _to_float(mult_m.group(1)) if mult_m else 1.0
        lect_diff = round((_to_float(lect_act_m.group(1)) - _to_float(lect_ant_m.group(1))) * mult, 2)

    consumo_kwh = round(_parse_consumo_kwh(cons_m.group(1), lect_diff=lect_diff), 2)
    importe_energia_bs = round(_to_float(ener_m.group(1)), 2)

    # Validación cruzada con tariff_engine.py
    esperado_ener = calcular_factura_ende_delbeni(consumo_kwh)["energia_facturada_bs"]
    if importe_energia_bs > 0 and abs(esperado_ener - importe_energia_bs) / importe_energia_bs > 0.25:
        print(
            f"ADVERTENCIA PDF {os.path.basename(pdf_path)} (Cod {cod_m.group(1)}): "
            f"consumo={consumo_kwh} kWh da energía esperada Bs. {esperado_ener:.2f} vs PDF Bs. {importe_energia_bs:.2f}."
        )
        if lect_diff is not None and lect_diff >= 0:
            esperado_lect = calcular_factura_ende_delbeni(lect_diff)["energia_facturada_bs"]
            if abs(esperado_lect - importe_energia_bs) / importe_energia_bs <= 0.25:
                print(f"  -> Corregido usando diferencia de lecturas: {lect_diff} kWh")
                consumo_kwh = lect_diff

    return {
        "archivo": os.path.basename(pdf_path),
        "codigo_consumidor": cod_m.group(1).strip(),
        "numero_medidor": med_m.group(1).strip(),
        "zona_direccion": zona,
        "ciudad": "Trinidad",
        "categoria": categoria,
        "mes": mes,
        "anio": anio,
        "periodo": periodo,
        "consumo_kwh": consumo_kwh,
        "lectura_diff_kwh": lect_diff,
        "importe_energia_bs": importe_energia_bs,
        "tasa_alumbrado_bs": round(_to_float(alum_m.group(1)), 2) if alum_m else 0.0,
        "tasa_aseo_bs": round(_to_float(aseo_m.group(1)), 2) if aseo_m else 0.0,
        "total_pagar_bs": round(_to_float(tot_m.group(1)), 2),
    }


def _parse_mes_label(text: str) -> Optional[Tuple[int, int, str]]:
    """Convierte etiquetas tipo 'NOV-2026' o 'NOV2026' en (mes, anio, '11/2026')."""
    clean = text.strip().upper().replace(" ", "").replace("_", "-")
    m = re.match(r"^([A-Z]{3})-?(\d{4})$", clean)
    if not m:
        return None
    abrev, anio_s = m.group(1), m.group(2)
    if abrev not in MESES_ABREV:
        return None
    mes = MESES_ABREV[abrev]
    anio = int(anio_s)
    return mes, anio, f"{mes:02d}/{anio}"


def extraer_datos_png(png_path: str, ocr: RapidOCR) -> Dict[str, Any]:
    """
    Lee el encabezado (código consumidor, medidor, categoría) y mide con precisión en píxeles
    las 13 barras azules respecto a las líneas del eje Y.
    """
    img = cv2.imread(png_path)
    if img is None:
        raise ValueError(f"No se pudo leer la imagen: {png_path}")
    h_img, w_img = img.shape[:2]

    ocr_res, _ = ocr(png_path)
    if not ocr_res:
        raise ValueError(f"OCR sin resultados en: {png_path}")

    codigo_consumidor: Optional[str] = None
    numero_medidor: Optional[str] = None
    categoria: str = "Domiciliario"

    y_ticks: List[Tuple[float, float]] = []  # (y_px, valor_kwh)
    x_months: List[Tuple[float, int, int, str]] = []  # (x_px, mes, anio, periodo)

    # Buscar posiciones de encabezados y ejes
    medidor_label_x = None
    cat_label_x = None

    items = []
    for box, text, _score in ocr_res:
        xs = [pt[0] for pt in box]
        ys = [pt[1] for pt in box]
        cx = sum(xs) / 4.0
        cy = sum(ys) / 4.0
        items.append((cx, cy, min(xs), max(xs), min(ys), max(ys), text.strip()))

    for cx, cy, x0, x1, y0, y1, text in items:
        up = text.upper()
        if "DATOS DEL CONSUMIDOR" in up:
            m = re.search(r"(\d+)", text)
            if m:
                codigo_consumidor = m.group(1)
        elif "MEDIDOR" in up and cy < h_img * 0.25:
            medidor_label_x = cx
        elif "CATEGORIA" in up or "CATEGORÍA" in up:
            if cy < h_img * 0.25:
                cat_label_x = cx

    # Extraer valores debajo de N° de Medidor y Categoría Tarifaria (sin leer Nombre/Razón Social)
    for cx, cy, x0, x1, y0, y1, text in items:
        if h_img * 0.16 < cy < h_img * 0.26:
            if medidor_label_x and abs(cx - medidor_label_x) < w_img * 0.12 and re.fullmatch(r"[A-Za-z0-9-]+", text):
                if "MEDIDOR" not in text.upper():
                    numero_medidor = text.strip()
            if cat_label_x and abs(cx - cat_label_x) < w_img * 0.12:
                if "DOM" in text.upper():
                    categoria = "Domiciliario"

    # Fallback para código consumidor si no vino junto a "Datos del Consumidor:"
    if not codigo_consumidor:
        for cx, cy, x0, x1, y0, y1, text in items:
            if h_img * 0.10 < cy < h_img * 0.16 and re.fullmatch(r"\d{1,6}", text):
                codigo_consumidor = text

    # Extraer ticks del eje Y (margen izquierdo del gráfico) y etiquetas de meses del eje X (abajo)
    for cx, cy, x0, x1, y0, y1, text in items:
        if cx < w_img * 0.20 and h_img * 0.28 < cy < h_img * 0.96:
            clean_num = text.replace(",", "").replace(".", "").strip()
            if re.fullmatch(r"\d+", clean_num):
                y_ticks.append((cy, float(clean_num)))
        elif cy > h_img * 0.85:
            parsed = _parse_mes_label(text)
            if parsed:
                mes, anio, periodo = parsed
                x_months.append((cx, mes, anio, periodo))

    x_months.sort(key=lambda t: t[0])

    # Detectar píxeles azules de las barras (BGR: B > 180, G > 100, R < 80, B - R > 80)
    b = img[:, :, 0].astype(np.int16)
    g = img[:, :, 1].astype(np.int16)
    r = img[:, :, 2].astype(np.int16)
    blue_mask = (b > 180) & (g > 90) & (r < 90) & ((b - r) > 80)

    # Estimar la línea base (y_zero) a partir de la fila inferior de todas las barras azules detectadas
    y_min_chart = int(h_img * 0.28)
    y_max_chart = int(h_img * 0.96)
    chart_blue = blue_mask[y_min_chart:y_max_chart, :]
    row_counts = chart_blue.sum(axis=1)
    blue_rows = np.where(row_counts > 20)[0]
    if len(blue_rows) == 0:
        raise ValueError(f"No se detectaron barras azules en: {png_path}")
    y_baseline = float(y_min_chart + int(blue_rows[-1]) + 1)

    # Incorporar el 0 si no fue detectado por OCR o refinar regresión lineal Y -> kWh
    has_zero = any(val == 0.0 for _, val in y_ticks)
    if not has_zero:
        y_ticks.append((y_baseline, 0.0))

    if len(y_ticks) < 2:
        raise ValueError(f"Insuficientes marcas en eje Y ({len(y_ticks)}) en: {png_path}")

    ys_arr = np.array([t[0] for t in y_ticks], dtype=np.float64)
    vals_arr = np.array([t[1] for t in y_ticks], dtype=np.float64)
    # Ajuste lineal: kwh = slope * y + intercept
    slope, intercept = np.polyfit(ys_arr, vals_arr, 1)

    # Medir la altura exacta de cada barra reconstruyendo las 13 posiciones equiespaciadas del eje X
    # aunque el OCR no haya leído todas las etiquetas individuales
    if len(x_months) >= 2:
        # Índice lineal de mes: anio * 12 + (mes - 1)
        m_idxs = np.array([anio * 12 + (mes - 1) for _, mes, anio, _ in x_months], dtype=np.float64)
        cxs = np.array([cx for cx, _, _, _ in x_months], dtype=np.float64)
        # Regresión lineal: cx = slope_x * m_idx + intercept_x (slope_x < 0 porque izq=reciente, der=antiguo)
        slope_x, intercept_x = np.polyfit(m_idxs, cxs, 1)
        dx_step = abs(slope_x)

        # Detectar el ancho real del área del gráfico mediante la línea base gris (y_baseline)
        y_base_int = min(h_img - 1, int(round(y_baseline)))
        base_band = img[max(0, y_base_int - 2):min(h_img, y_base_int + 3), :]
        # Píxeles no blancos (grises de eje o azules de barra)
        non_white = (base_band.min(axis=2) < 235).any(axis=0)
        plot_cols = np.where(non_white & (np.arange(w_img) > w_img * 0.12) & (np.arange(w_img) < w_img * 0.98))[0]
        if len(plot_cols) > 0:
            x_plot_left = float(plot_cols[0])
            x_plot_right = float(plot_cols[-1])
        else:
            x_plot_left = float(cxs.min() - 0.5 * dx_step)
            x_plot_right = float(cxs.max() + 0.5 * dx_step)

        # Primera y última columna de los 13 meses en el gráfico
        x_first_slot = x_plot_left + 0.5 * dx_step
        x_last_slot = x_plot_right - 0.5 * dx_step
        m_left = int(round((x_first_slot - intercept_x) / slope_x))
        m_right = int(round((x_last_slot - intercept_x) / slope_x))

        # Asegurar secuencia continua de exactamente 13 meses si el ancho coincide (~13 slots)
        n_slots = m_left - m_right + 1
        if n_slots < 13:
            m_right = m_left - 12
        elif n_slots > 13:
            m_right = m_left - 12

        slots_meses = []
        for m_i in range(m_left, m_right - 1, -1):
            anio_s = m_i // 12
            mes_s = (m_i % 12) + 1
            cx_s = float(slope_x * m_i + intercept_x)
            slots_meses.append((cx_s, mes_s, anio_s, f"{mes_s:02d}/{anio_s}"))
    else:
        slots_meses = x_months

    barras: List[Dict[str, Any]] = []
    for cx, mes, anio, periodo in slots_meses:
        x_int = int(round(cx))
        x_left = max(0, x_int - 12)
        x_right = min(w_img, x_int + 13)
        strip = blue_mask[y_min_chart:int(y_baseline), x_left:x_right]
        strip_w = strip.shape[1]
        col_blue_rows = np.where(strip.sum(axis=1) >= max(3, strip_w * 0.4))[0]
        if len(col_blue_rows) == 0:
            kwh_medido = 0.0
        else:
            y_top = float(y_min_chart + int(col_blue_rows[0]))
            kwh_medido = max(0.0, float(round(slope * y_top + intercept)))

        barras.append({
            "mes": mes,
            "anio": anio,
            "periodo": periodo,
            "consumo_kwh": kwh_medido,
        })

    return {
        "archivo": os.path.basename(png_path),
        "codigo_consumidor": codigo_consumidor,
        "numero_medidor": numero_medidor,
        "categoria": categoria,
        "barras": barras,
    }


def main():
    init_db()
    ocr = RapidOCR()

    pdf_files = sorted(glob.glob(os.path.join(CONSUMO_DIR, "*.pdf")))
    png_files = sorted(glob.glob(os.path.join(CONSUMO_DIR, "*.png")))
    print(f"Archivos encontrados -> PDFs: {len(pdf_files)} | PNGs: {len(png_files)}")

    pdfs_por_clave: Dict[Tuple[str, str], Dict[str, Any]] = {}
    pdfs_por_medidor: Dict[str, Dict[str, Any]] = {}
    pdfs_por_codigo: Dict[str, Dict[str, Any]] = {}
    for p in pdf_files:
        d = extraer_datos_pdf(p)
        pdfs_por_clave[(d["codigo_consumidor"], d["numero_medidor"])] = d
        pdfs_por_medidor[d["numero_medidor"]] = d
        pdfs_por_codigo[d["codigo_consumidor"]] = d

    pngs_list: List[Dict[str, Any]] = []
    for img_p in png_files:
        pngs_list.append(extraer_datos_png(img_p, ocr))

    # Cruzar PNG <-> PDF
    emparejados: List[Tuple[Dict[str, Any], Dict[str, Any]]] = []
    sin_cruce: List[str] = []
    for png in pngs_list:
        cod = png["codigo_consumidor"] or ""
        med = png["numero_medidor"] or ""
        pdf = pdfs_por_clave.get((cod, med)) or pdfs_por_medidor.get(med) or pdfs_por_codigo.get(cod)
        if pdf:
            emparejados.append((pdf, png))
        else:
            sin_cruce.append(f"{png['archivo']} (cod={cod}, med={med})")

    if sin_cruce:
        print("ADVERTENCIA - PNGs sin cruce:", sin_cruce)

    conn = get_connection()
    total_meses_guardados = 0
    errores_cruce_kwh: List[float] = []
    muestra_resumen: List[Dict[str, Any]] = []

    try:
        # Limpiar tablas nuevas para carga idempotente
        conn.execute("DELETE FROM historico_ende_mensual")
        conn.execute("DELETE FROM medidores_ende")

        for pdf, png in emparejados:
            cur = conn.execute(
                """
                INSERT INTO medidores_ende (codigo_consumidor, numero_medidor, zona_direccion, ciudad, categoria)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    pdf["codigo_consumidor"],
                    pdf["numero_medidor"],
                    pdf["zona_direccion"],
                    pdf["ciudad"],
                    pdf["categoria"],
                ),
            )
            medidor_id = cur.lastrowid

            barras_por_periodo = {b["periodo"]: b for b in png["barras"]}
            # Asegurar que el periodo del PDF también esté incluido aunque faltara en el PNG
            periodos_ordenados = sorted(
                set(barras_por_periodo.keys()) | {pdf["periodo"]},
                key=lambda per: (int(per.split("/")[1]), int(per.split("/")[0])),
            )

            for per in periodos_ordenados:
                mes_i = int(per.split("/")[0])
                anio_i = int(per.split("/")[1])
                barra = barras_por_periodo.get(per)
                kwh_png = barra["consumo_kwh"] if barra else None

                if per == pdf["periodo"]:
                    kwh_final = pdf["consumo_kwh"]
                    energia_bs = pdf["importe_energia_bs"]
                    alum_bs = pdf["tasa_alumbrado_bs"]
                    aseo_bs = pdf["tasa_aseo_bs"]
                    total_bs = pdf["total_pagar_bs"]
                    fuente = "PDF"
                    diff_kwh = round(abs(kwh_final - kwh_png), 2) if kwh_png is not None else None
                    if diff_kwh is not None:
                        errores_cruce_kwh.append(diff_kwh)
                else:
                    kwh_final = kwh_png if kwh_png is not None else 0.0
                    fact = calcular_factura_ende_delbeni(kwh_final)
                    energia_bs = fact["energia_facturada_bs"]
                    alum_bs = fact["alumbrado_publico_bs"]
                    aseo_bs = fact["aseo_urbano_bs"]
                    total_bs = fact["total_factura_bs"]
                    fuente = "PNG_TARIFF_ENGINE"
                    diff_kwh = None

                conn.execute(
                    """
                    INSERT INTO historico_ende_mensual (
                        medidor_id, periodo, mes, anio, consumo_kwh,
                        importe_energia_bs, tasa_alumbrado_bs, tasa_aseo_bs, total_pagar_bs,
                        fuente, consumo_png_kwh, diferencia_png_pdf_kwh
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        medidor_id, per, mes_i, anio_i, kwh_final,
                        energia_bs, alum_bs, aseo_bs, total_bs,
                        fuente, kwh_png, diff_kwh,
                    ),
                )
                total_meses_guardados += 1

            if len(muestra_resumen) < 3:
                muestra_resumen.append({
                    "codigo_consumidor": pdf["codigo_consumidor"],
                    "numero_medidor": pdf["numero_medidor"],
                    "zona_direccion": pdf["zona_direccion"],
                    "periodo_pdf": pdf["periodo"],
                    "consumo_kwh": pdf["consumo_kwh"],
                    "consumo_png_kwh": barras_por_periodo.get(pdf["periodo"], {}).get("consumo_kwh"),
                    "energia_bs": pdf["importe_energia_bs"],
                    "alumbrado_bs": pdf["tasa_alumbrado_bs"],
                    "aseo_bs": pdf["tasa_aseo_bs"],
                    "total_bs": pdf["total_pagar_bs"],
                    "meses_cargados": len(periodos_ordenados),
                })

        conn.commit()

        # Auditoría final en BD
        inconsistentes = 0
        rows_check = conn.execute(
            """
            SELECT m.codigo_consumidor, m.numero_medidor, h.periodo, h.consumo_kwh, h.importe_energia_bs
            FROM historico_ende_mensual h
            JOIN medidores_ende m ON m.id = h.medidor_id
            """
        ).fetchall()
        for rc in rows_check:
            esp = calcular_factura_ende_delbeni(float(rc["consumo_kwh"]))["energia_facturada_bs"]
            real_e = float(rc["importe_energia_bs"])
            if real_e > 0 and abs(esp - real_e) / real_e > 0.25:
                inconsistentes += 1
                print(f"INCONSISTENCIA: Cod {rc['codigo_consumidor']} {rc['periodo']} kWh={rc['consumo_kwh']} ener={real_e} esp={esp}")

        incompletos = conn.execute(
            """
            SELECT m.codigo_consumidor, m.numero_medidor, COUNT(h.id) AS cnt
            FROM medidores_ende m
            LEFT JOIN historico_ende_mensual h ON h.medidor_id = m.id
            GROUP BY m.id
            HAVING cnt < 13
            ORDER BY CAST(m.codigo_consumidor AS INTEGER)
            """
        ).fetchall()

        cod114_rows = conn.execute(
            """
            SELECT h.periodo, h.consumo_kwh, h.importe_energia_bs, h.tasa_alumbrado_bs, h.tasa_aseo_bs, h.total_pagar_bs, h.fuente
            FROM historico_ende_mensual h
            JOIN medidores_ende m ON m.id = h.medidor_id
            WHERE m.codigo_consumidor = '114'
            ORDER BY h.anio ASC, h.mes ASC
            """
        ).fetchall()
    finally:
        conn.close()

    err_prom = round(sum(errores_cruce_kwh) / len(errores_cruce_kwh), 2) if errores_cruce_kwh else 0.0
    err_max = round(max(errores_cruce_kwh), 2) if errores_cruce_kwh else 0.0

    print("\n=== RESUMEN DE VERIFICACIÓN ===")
    print(f"Medidores cargados en BD       : {len(emparejados)}")
    print(f"Registros mensuales cargados   : {total_meses_guardados}")
    print(f"Cruces exitosos PDF <-> PNG    : {len(emparejados)} / {len(pdf_files)}")
    print(f"Comparaciones mes PDF vs PNG   : {len(errores_cruce_kwh)}")
    print(f"Error promedio PNG vs PDF (kWh): {err_prom} kWh (Máx: {err_max} kWh)")
    print(f"Registros inconsistentes (>25%): {inconsistentes}")
    print(f"Medidores con < 13 meses       : {[(r['codigo_consumidor'], r['numero_medidor'], r['cnt']) for r in incompletos]}")
    print("\n--- Tabla completa Medidor 320048 (Cód. 114) ---")
    for r in cod114_rows:
        print(
            f"  {r['periodo']} | {r['consumo_kwh']:6.1f} kWh | Energía: Bs. {r['importe_energia_bs']:7.2f} | "
            f"Alumb: Bs. {r['tasa_alumbrado_bs']:6.2f} | Aseo: Bs. {r['tasa_aseo_bs']:6.2f} | "
            f"Total: Bs. {r['total_pagar_bs']:7.2f} | {r['fuente']}"
        )


if __name__ == "__main__":
    main()
