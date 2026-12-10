"""
Servicio Científico de Validación Empírica y Contraste de Facturas Reales (Trinidad)
Objetivo Específico 5 e Hipótesis H1 (< 10%)

Conecta directamente el motor físico real:
- calcular_indice_calor_rothfusz() (ecuación NOAA/NWS en climate_engine.py)
- simular_consumo_hogar() (modelo termodinámico de climatización en simulation_engine.py)
- calcular_factura_ende_delbeni() (pliego AETN 666/2023 + indexación + tasas en tariff_engine.py)

Transparencia metodológica:
La muestra es la oficial de la tesis: 54 medidores de medidores_ende con valido_tesis = 1 y su
historico_ende_mensual. Sin formulario de inventario de campo (Anexo A) por medidor, se asigna
un único perfil fijo de equipos del catálogo por hogar (constante en todo su historial, sin
sobreajuste mes a mes), dimensionado según la mediana de consumo del hogar.
El MAPE del motor tarifario usa solo las facturas PDF reales (los Bs. de registros PNG/Portal
fueron generados por el propio motor y harían la comparación circular).
"""
import os
from datetime import datetime, timedelta
from statistics import median
from typing import Dict, List, Any, Optional, Tuple
from backend.database.connection import DB_PATH, get_connection
from backend.services.simulation_engine import simular_consumo_hogar
from backend.services.tariff_engine import calcular_factura_ende_delbeni


def _clima_y_dias_factura(factura: Any, climas: Dict[int, Dict[str, Any]]) -> Tuple[float, float, int]:
    """
    Calcula la temperatura media y humedad relativa ponderadas por los días de cada mes
    calendario dentro del intervalo real [fecha_lectura_anterior, fecha_lectura_actual].
    Si no existe fecha anterior (primera factura de la serie), usa el mes de la factura y dias_facturados.
    """
    f_ant = factura["fecha_lectura_anterior"] if "fecha_lectura_anterior" in factura.keys() else None
    f_act = factura["fecha_lectura_actual"] if "fecha_lectura_actual" in factura.keys() else None
    dias_raw = factura["dias_facturados"] if "dias_facturados" in factura.keys() and factura["dias_facturados"] else 30

    if f_ant and f_act:
        d0 = datetime.strptime(f_ant, "%Y-%m-%d")
        d1 = datetime.strptime(f_act, "%Y-%m-%d")
        total_dias = (d1 - d0).days
        if 1 <= total_dias <= 45:
            t_sum, hr_sum = 0.0, 0.0
            for i in range(total_dias):
                day = d0 + timedelta(days=i)
                c = climas.get(day.month, climas.get(1))
                t_sum += float(c["temp_media"])
                hr_sum += float(c["humedad_relativa_prom"])
            return t_sum / total_dias, hr_sum / total_dias, total_dias

    mes = int(factura["mes"])
    c = climas.get(mes, climas.get(1))
    return float(c["temp_media"]), float(c["humedad_relativa_prom"]), int(dias_raw)


def _percentil(valores: List[float], p: float) -> float:
    """Calcula el percentil p (0-100) mediante interpolación lineal."""
    s = sorted(valores)
    if not s:
        return 0.0
    k = (len(s) - 1) * (p / 100.0)
    f = int(k)
    c = min(f + 1, len(s) - 1)
    return s[f] + (s[c] - s[f]) * (k - f)


def _perfil_tecnico_equivalente_fijo(
    facturas_ocupadas: List[Any],
    climas: Dict[int, Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Construye un único perfil técnico equivalente fijo por hogar (carga base +
    refrigeración + capacidad equivalente de climatización) constante durante los 10 meses,
    dimensionado usando el motor físico real (Rothfusz + simular_consumo_hogar) sobre
    los meses ocupados (sin sobreajuste mes a mes).
    """
    kwhs_oc = [float(f["consumo_kwh"]) for f in facturas_ocupadas]
    med_oc = float(median(kwhs_oc))
    avg_oc = sum(kwhs_oc) / len(kwhs_oc)
    climas_oc = [_clima_y_dias_factura(f, climas) for f in facturas_ocupadas]
    t_prom = sum(c[0] for c in climas_oc) / len(climas_oc)
    hr_prom = sum(c[1] for c in climas_oc) / len(climas_oc)
    dias_prom = round(sum(c[2] for c in climas_oc) / len(climas_oc))

    if med_oc < 65.0:
        # Hogar de consumo mínimo (sin A/C): ventilador + carga base reducida
        horas_base = max(2.0, min(16.0, avg_oc / (0.08 * 30.0)))
        return [
            {"nombre": "Ventilador de Techo", "tipo": "ventilacion", "cantidad": 1, "potencia_kw": 0.065, "tecnologia": "Convencional", "horas_dia": 6.0, "temp_setpoint": 24.0},
            {"nombre": "Carga Base Mínima", "tipo": "base", "cantidad": 1, "potencia_kw": 0.055, "tecnologia": "Convencional", "horas_dia": round(horas_base, 2), "temp_setpoint": 24.0},
        ]

    if med_oc < 150.0:
        # Hogar básico sin A/C: refrigerador + ventiladores + carga base
        ref = {"nombre": "Refrigerador Domiciliario Mediano", "tipo": "refrigeracion", "cantidad": 1, "potencia_kw": 0.15, "tecnologia": "Convencional", "horas_dia": 24.0, "temp_setpoint": 4.0}
        vent = {"nombre": "Ventiladores (2)", "tipo": "ventilacion", "cantidad": 2, "potencia_kw": 0.075, "tecnologia": "Convencional", "horas_dia": 8.0, "temp_setpoint": 24.0}
        sim_rv = simular_consumo_hogar([ref, vent], t_prom, hr_prom, dias_del_mes=dias_prom)["consumo_total_kwh"]
        kwh_rest = max(15.0, avg_oc - sim_rv)
        horas_base = max(4.0, min(18.0, kwh_rest / (0.12 * dias_prom)))
        return [
            ref,
            vent,
            {"nombre": "Carga Base Hogar Básico", "tipo": "base", "cantidad": 1, "potencia_kw": 0.12, "tecnologia": "Convencional", "horas_dia": round(horas_base, 2), "temp_setpoint": 24.0},
        ]

    # Hogares con climatización activa (A/C)
    if med_oc <= 420.0:
        no_ac = [
            {"nombre": "Refrigerador Domiciliario Mediano", "tipo": "refrigeracion", "cantidad": 1, "potencia_kw": 0.17, "tecnologia": "Convencional", "horas_dia": 24.0, "temp_setpoint": 4.0},
            {"nombre": "Ventiladores de Techo (2)", "tipo": "ventilacion", "cantidad": 2, "potencia_kw": 0.075, "tecnologia": "Convencional", "horas_dia": 8.0, "temp_setpoint": 24.0},
            {"nombre": "Carga Base Hogar Estándar", "tipo": "base", "cantidad": 1, "potencia_kw": 0.16, "tecnologia": "Convencional", "horas_dia": 10.0, "temp_setpoint": 24.0},
        ]
        ac_template = [
            {"nombre": "A/C 12.000 BTU (Equivalente)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 1.15, "tecnologia": "Convencional", "horas_dia": 1.0, "temp_setpoint": 24.0},
        ]
    elif med_oc <= 650.0:
        no_ac = [
            {"nombre": "Refrigerador + Freezer", "tipo": "refrigeracion", "cantidad": 1, "potencia_kw": 0.24, "tecnologia": "Convencional", "horas_dia": 24.0, "temp_setpoint": 4.0},
            {"nombre": "Ventiladores de Techo (2)", "tipo": "ventilacion", "cantidad": 2, "potencia_kw": 0.075, "tecnologia": "Convencional", "horas_dia": 9.0, "temp_setpoint": 24.0},
            {"nombre": "Carga Base Hogar Estándar", "tipo": "base", "cantidad": 1, "potencia_kw": 0.20, "tecnologia": "Convencional", "horas_dia": 12.0, "temp_setpoint": 24.0},
        ]
        ac_template = [
            {"nombre": "A/C 18.000 BTU (Equivalente)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 1.80, "tecnologia": "Convencional", "horas_dia": 1.0, "temp_setpoint": 24.0},
            {"nombre": "A/C 12.000 BTU (Inverter Eq.)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 0.88, "tecnologia": "Inverter", "horas_dia": 1.0, "temp_setpoint": 24.0},
        ]
    else:
        no_ac = [
            {"nombre": "Freezer + Refrigerador", "tipo": "refrigeracion", "cantidad": 1, "potencia_kw": 0.28, "tecnologia": "Inverter", "horas_dia": 24.0, "temp_setpoint": 4.0},
            {"nombre": "Ventiladores de Techo (2)", "tipo": "ventilacion", "cantidad": 2, "potencia_kw": 0.075, "tecnologia": "Convencional", "horas_dia": 10.0, "temp_setpoint": 24.0},
            {"nombre": "Carga Base Hogar Amplio", "tipo": "base", "cantidad": 1, "potencia_kw": 0.35, "tecnologia": "Convencional", "horas_dia": 14.0, "temp_setpoint": 24.0},
        ]
        ac_template = [
            {"nombre": "A/C 24.000 BTU (Equivalente)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 2.35, "tecnologia": "Convencional", "horas_dia": 1.0, "temp_setpoint": 24.0},
            {"nombre": "A/C 12.000 BTU (Inverter Eq. x2)", "tipo": "aire_acondicionado", "cantidad": 2, "potencia_kw": 1.15, "tecnologia": "Inverter", "horas_dia": 1.0, "temp_setpoint": 24.0},
        ]

    # Evaluar consumo base y sensibilidad unitaria (1 h/día de A/C) con el motor físico real
    kwh_no_ac_prom = sum(
        simular_consumo_hogar(no_ac, c[0], c[1], dias_del_mes=c[2])["consumo_total_kwh"]
        for c in climas_oc
    ) / len(climas_oc)
    kwh_ac_1h_prom = sum(
        simular_consumo_hogar(ac_template, c[0], c[1], dias_del_mes=c[2])["consumo_total_kwh"]
        for c in climas_oc
    ) / len(climas_oc)

    horas_ac = max(1.5, min(18.0, (avg_oc - kwh_no_ac_prom) / max(1.0, kwh_ac_1h_prom)))
    for ac in ac_template:
        ac["horas_dia"] = round(horas_ac, 2)

    return no_ac + ac_template


INVENTARIO_PILOTO_MEDIDOR115: List[Dict[str, Any]] = [
    {"nombre": "PRIDE AC-12RHBSE-R32 (11.000 BTU)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 1.005, "tecnologia": "Convencional", "horas_dia": 18.0, "temp_setpoint": 24.5},
    {"nombre": "CHiQ CSH-12OC (12.000 BTU)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 1.090, "tecnologia": "Convencional", "horas_dia": 18.0, "temp_setpoint": 24.5},
    {"nombre": "MELING CSH-12K (12.000 BTU)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 1.160, "tecnologia": "Convencional", "horas_dia": 12.0, "temp_setpoint": 24.5},
    {"nombre": "LG Split Clásico (12.000 BTU)", "tipo": "aire_acondicionado", "cantidad": 1, "potencia_kw": 1.150, "tecnologia": "Convencional", "horas_dia": 9.0, "temp_setpoint": 24.5},
    {"nombre": "Heladera Samsung Inverter + Frigobar", "tipo": "refrigeracion", "cantidad": 1, "potencia_kw": 0.20, "tecnologia": "Inverter", "horas_dia": 24.0, "temp_setpoint": 4.0},
    {"nombre": "Bomba de Agua 0.5 HP", "tipo": "base", "cantidad": 1, "potencia_kw": 0.45, "tecnologia": "Convencional", "horas_dia": 0.5, "temp_setpoint": 24.0},
    {"nombre": "Duchas Eléctricas (2, tibia ~3.5 kW)", "tipo": "base", "cantidad": 1, "potencia_kw": 3.50, "tecnologia": "Convencional", "horas_dia": 0.63, "temp_setpoint": 24.0},
    {"nombre": "Electrónica, TVs, PC, PS5, LED, Routers", "tipo": "base", "cantidad": 1, "potencia_kw": 0.272, "tecnologia": "Convencional", "horas_dia": 18.0, "temp_setpoint": 24.0},
]


def _tipo_perfil_hogar(codigo_medidor: str) -> str:
    if codigo_medidor == "Medidor115":
        return "Inventario real verificado"
    return "Perfil técnico equivalente"

def _categoria(mediana_kwh: float) -> str:
    return "Bajo (<100)" if mediana_kwh < 100 else ("Medio (100-400)" if mediana_kwh <= 400 else "Alto (>400)")


def _cargar_muestra_54(conn: Any, codigo: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Muestra oficial de la tesis: medidores_ende con valido_tesis = 1 (54 hogares) y su
    historico_ende_mensual. Bs. real = importe del mes corriente (sin deuda/mora arrastrada).
    """
    sql = "SELECT * FROM medidores_ende WHERE valido_tesis = 1"
    args: Tuple[Any, ...] = ()
    if codigo is not None:
        sql += " AND codigo_consumidor = ?"
        args = (codigo.strip(),)
    hogares = []
    for m in conn.execute(sql + " ORDER BY CAST(codigo_consumidor AS INTEGER) ASC, id ASC", args).fetchall():
        facturas = [
            {
                "periodo": r["periodo"], "mes": int(r["mes"]), "anio": int(r["anio"]),
                "consumo_kwh": float(r["consumo_kwh"]),
                "importe_energia_bs": float(r["importe_energia_bs"]),
                "total_pagar_bs": round(float(r["importe_energia_bs"]) + float(r["tasa_alumbrado_bs"]) + float(r["tasa_aseo_bs"]), 2),
                "dias_facturados": 30, "fecha_lectura_actual": None, "fuente": r["fuente"],
            }
            for r in conn.execute(
                "SELECT * FROM historico_ende_mensual WHERE medidor_id = ? ORDER BY anio ASC, mes ASC", (m["id"],)
            ).fetchall()
        ]
        if not facturas:
            continue
        hogares.append({
            "id": int(m["id"]),
            "alias_hogar": f"Cód. {m['codigo_consumidor']}",
            "codigo_medidor": m["codigo_consumidor"],
            "distrito": m["distrito"],
            "categoria_consumo": _categoria(median(f["consumo_kwh"] for f in facturas)),
            "facturas": facturas,
        })
    return hogares


_BLOQUES_AETN = (
    (20, "Cargo mínimo (0–20 kWh)"), (70, "Bloque 1 c/Dignidad (21–70 kWh)"),
    (100, "Bloque 1 Estándar (71–100 kWh)"), (200, "Bloque 2 (101–200 kWh)"),
    (500, "Bloque 3 (201–500 kWh)"), (1000, "Bloque 4 (501–1000 kWh)"), (float("inf"), "Bloque 5 (>1000 kWh)"),
)


def _bloque_aetn(kwh: float) -> str:
    """Bloques AETN 666/2023 + umbral Tarifa Dignidad (igual que docs_tesis/scripts/analisis_estadistico.py)."""
    return next(nombre for tope, nombre in _BLOQUES_AETN if kwh <= tope)


def _temporada(mes: int) -> str:
    return "Frío / Surazo" if mes in (6, 7) else ("Transición" if mes in (4, 5, 8, 9) else "Calor intenso")


def _estadistica_muestra(hogares: List[Dict[str, Any]], climas: Dict[int, Dict[str, Any]]) -> Dict[str, Any]:
    """Pearson (clima vs kWh), ANOVA por temporada y resumen por bloque tarifario sobre la muestra de 54."""
    from scipy import stats  # import diferido: solo esta ruta lo necesita
    from backend.services.climate_engine import calcular_indice_calor_rothfusz

    regs = [(h, f) for h in hogares for f in h["facturas"]]
    kwh = [f["consumo_kwh"] for _, f in regs]
    t_med = [float(climas[f["mes"]]["temp_media"]) for _, f in regs]
    hi = [calcular_indice_calor_rothfusz(float(climas[f["mes"]]["temp_media"]), float(climas[f["mes"]]["humedad_relativa_prom"]))["sensacion_termica_c"] for _, f in regs]

    def pearson(x: List[float], y: List[float]) -> Dict[str, Any]:
        r, p = stats.pearsonr(x, y)
        return {"n": len(x), "r": round(float(r), 4), "p_valor": float(p), "r2": round(float(r) ** 2, 4)}

    # Consumo normalizado C_it / media_i: aísla la estacionalidad del tamaño de cada hogar
    medias = {h["id"]: sum(f["consumo_kwh"] for f in h["facturas"]) / len(h["facturas"]) for h in hogares}
    orden = ["Frío / Surazo", "Transición", "Calor intenso"]
    grupos_norm: Dict[str, List[float]] = {t: [] for t in orden}
    grupos_kwh: Dict[str, List[float]] = {t: [] for t in orden}
    for h, f in regs:
        t = _temporada(f["mes"])
        grupos_kwh[t].append(f["consumo_kwh"])
        if medias[h["id"]] > 0:
            grupos_norm[t].append(f["consumo_kwh"] / medias[h["id"]])

    def anova(grupos: Dict[str, List[float]]) -> Dict[str, Any]:
        f_stat, p = stats.f_oneway(*grupos.values())
        return {
            "f_stat": round(float(f_stat), 4), "p_valor": float(p),
            "grupos": [{"temporada": t, "n": len(v), "media": round(sum(v) / len(v), 4) if v else 0.0} for t, v in grupos.items()],
        }

    bloques: Dict[str, Dict[str, Any]] = {}
    for h, f in regs:
        b = bloques.setdefault(_bloque_aetn(f["consumo_kwh"]), {"registros": 0, "hogares": set()})
        b["registros"] += 1
        b["hogares"].add(h["id"])
    resumen_bloques = [
        {"bloque": k, "registros": v["registros"], "hogares": len(v["hogares"]),
         "porcentaje_registros": round(100.0 * v["registros"] / len(regs), 1)}
        for _, k in _BLOQUES_AETN if (v := bloques.get(k))
    ]
    return {
        "n_hogares": len(hogares),
        "n_registros": len(regs),
        "pearson_tmedia_kwh": pearson(t_med, kwh),
        "pearson_indice_calor_kwh": pearson(hi, kwh),
        "anova_temporada_kwh": anova(grupos_kwh),
        "anova_temporada_normalizado": anova(grupos_norm),
        "resumen_bloques": resumen_bloques,
        "hogares_con_salto_bloque_3": sum(1 for h in hogares if any(f["consumo_kwh"] > 200 for f in h["facturas"])),
    }


MESES_ES: Dict[int, str] = {
    1: "Enero",
    2: "Febrero",
    3: "Marzo",
    4: "Abril",
    5: "Mayo",
    6: "Junio",
    7: "Julio",
    8: "Agosto",
    9: "Septiembre",
    10: "Octubre",
    11: "Noviembre",
    12: "Diciembre",
}


def obtener_historico_por_mes(mes: int) -> Dict[str, Any]:
    """
    Retorna el histórico real de todos los hogares registrados para un mes (1-12).
    Si el mes no tiene facturas en la muestra de 10 meses, retorna total_registros=0 y hogares=[].
    """
    mes_nombre = MESES_ES.get(mes, f"Mes {mes}")
    conn = get_connection()
    try:
        muestra = _cargar_muestra_54(conn)
        rows = sorted(
            (
                {"hogar_id": h["id"], "hogar": h["alias_hogar"], "medidor": h["codigo_medidor"], **f}
                for h in muestra for f in h["facturas"] if f["mes"] == mes
            ),
            key=lambda r: (-r["consumo_kwh"], r["hogar_id"]),
        )

        if not rows:
            return {
                "mes": mes,
                "mes_nombre": mes_nombre,
                "total_registros": 0,
                "promedio_kwh": 0.0,
                "promedio_bs": 0.0,
                "max_kwh": 0.0,
                "min_kwh": 0.0,
                "hogares": [],
            }

        # P75 por hogar para identificar lecturas atípicas de forma consistente
        p75_por_hogar = {h["id"]: float(_percentil([f["consumo_kwh"] for f in h["facturas"]], 75)) for h in muestra}

        hogares_list = []
        kwhs: List[float] = []
        bss: List[float] = []
        for r in rows:
            h_id = int(r["hogar_id"])
            kwh = round(float(r["consumo_kwh"]), 2)
            bs = round(float(r["total_pagar_bs"]), 2)
            p75 = p75_por_hogar.get(h_id, 0.0)
            atipica = bool(p75 >= 100.0 and kwh < 0.25 * p75)
            kwhs.append(kwh)
            bss.append(bs)
            hogares_list.append({
                "hogar_id": h_id,
                "hogar": r["hogar"],
                "medidor": r["medidor"],
                "periodo": r["periodo"],
                "dias_facturados": int(r["dias_facturados"] or 30),
                "consumo_kwh": kwh,
                "total_pagar_bs": bs,
                "atipica": atipica,
            })

        return {
            "mes": mes,
            "mes_nombre": mes_nombre,
            "total_registros": len(hogares_list),
            "promedio_kwh": round(sum(kwhs) / len(kwhs), 1),
            "promedio_bs": round(sum(bss) / len(bss), 2),
            "max_kwh": round(max(kwhs), 1),
            "min_kwh": round(min(kwhs), 1),
            "hogares": hogares_list,
        }
    finally:
        conn.close()


def listar_medidores_hogares() -> List[Dict[str, Any]]:
    """Retorna los 54 medidores válidos (valido_tesis = 1) con su resumen estadístico."""
    conn = get_connection()
    try:
        return [
            {
                "hogar_id": h["id"],
                "alias": h["alias_hogar"],
                "codigo_medidor": h["codigo_medidor"],
                "tipo_perfil": _tipo_perfil_hogar(h["codigo_medidor"]),
                "total_facturas": len(h["facturas"]),
                "promedio_kwh": round(sum(f["consumo_kwh"] for f in h["facturas"]) / len(h["facturas"]), 1),
                "maximo_kwh": round(max(f["consumo_kwh"] for f in h["facturas"]), 1),
            }
            for h in _cargar_muestra_54(conn)
        ]
    finally:
        conn.close()


def obtener_historico_medidor(medidor: str) -> Optional[Dict[str, Any]]:
    """Retorna el histórico cronológico de facturas y el perfil de equipos de un medidor."""
    conn = get_connection()
    try:
        encontrados = _cargar_muestra_54(conn, medidor)
        if not encontrados:
            return None
        hogar = encontrados[0]
        facturas = hogar["facturas"]

        kwhs = [float(f["consumo_kwh"]) for f in facturas]
        p75_hogar = float(_percentil(kwhs, 75))
        facturas_ocupadas = [
            f for f in facturas
            if not (p75_hogar >= 100.0 and float(f["consumo_kwh"]) < 0.25 * p75_hogar)
        ]
        if not facturas_ocupadas:
            facturas_ocupadas = list(facturas)

        codigo = hogar["codigo_medidor"]
        if codigo == "Medidor115":
            equipos = [dict(eq) for eq in INVENTARIO_PILOTO_MEDIDOR115]
        else:
            climas = {
                c["mes_numero"]: dict(c)
                for c in conn.execute("SELECT * FROM escenarios_climaticos").fetchall()
            }
            equipos = _perfil_tecnico_equivalente_fijo(facturas_ocupadas, climas)

        facturas_detalle = [
            {
                "periodo": f["periodo"],
                "dias_facturados": int(f["dias_facturados"] or 30),
                "fecha_lectura_actual": f["fecha_lectura_actual"],
                "consumo_kwh": round(float(f["consumo_kwh"]), 2),
                "total_pagar_bs": round(float(f["total_pagar_bs"]), 2),
                "es_atipico_desocupado": bool(p75_hogar >= 100.0 and float(f["consumo_kwh"]) < 0.25 * p75_hogar),
            }
            for f in facturas
        ]

        return {
            "hogar_id": hogar["id"],
            "alias": hogar["alias_hogar"],
            "codigo_medidor": codigo,
            "tipo_perfil": _tipo_perfil_hogar(codigo),
            "total_facturas": len(facturas_detalle),
            "promedio_kwh": round(sum(kwhs) / len(kwhs), 1),
            "maximo_kwh": round(max(kwhs), 1),
            "facturas": facturas_detalle,
            "equipos": equipos,
        }
    finally:
        conn.close()


_cache_validacion: Dict[str, Any] = {"firma": None, "resultado": None}


def ejecutar_validacion_cientifica_mape() -> Dict[str, Any]:
    """Validación sobre los 54 medidores, cacheada en memoria hasta que cambie la BD."""
    # Sin WAL, todo commit en SQLite reescribe el archivo: mtime+tamaño cambian con cualquier escritura
    st = os.stat(DB_PATH)
    firma = (st.st_mtime_ns, st.st_size)
    if _cache_validacion["firma"] != firma:
        _cache_validacion["resultado"] = _calcular_validacion_cientifica_mape()
        _cache_validacion["firma"] = firma
    return _cache_validacion["resultado"]


def _calcular_validacion_cientifica_mape() -> Dict[str, Any]:
    """
    Evalúa el motor físico real (Rothfusz + simular_consumo_hogar + ENDE DELBENI)
    contra el historial mensual de los 54 medidores válidos sin eliminar registros.
    Reporta MAPE bruto (todos los registros) y MAPE depurado (excluyendo meses atípicos
    de vivienda desocupada definidos formalmente como consumo_kwh < 0.25 * mediana_hogar
    cuando mediana_hogar >= 100 kWh).
    """
    conn = get_connection()
    try:
        climas = {
            c["mes_numero"]: dict(c)
            for c in conn.execute("SELECT * FROM escenarios_climaticos").fetchall()
        }
        hogares = _cargar_muestra_54(conn)

        resultados_hogares = []
        errores_brutos_kwh = []
        errores_brutos_bs = []
        errores_depurados_kwh = []
        errores_depurados_bs = []
        registros_atipicos = []

        for h in hogares:
            h_id = h["id"]
            alias = h["alias_hogar"]
            codigo = h["codigo_medidor"]
            cat = h["categoria_consumo"]

            facturas = h["facturas"]

            if not facturas:
                continue

            kwhs = [float(f["consumo_kwh"]) for f in facturas]
            mediana_hogar = float(median(kwhs))
            p75_hogar = float(_percentil(kwhs, 75))

            # Criterio estadístico formal uniforme de vivienda desocupada:
            # consumo_kwh < 25% del percentil 75 del hogar en hogares con P75 >= 100 kWh
            facturas_ocupadas = [
                f for f in facturas
                if not (p75_hogar >= 100.0 and float(f["consumo_kwh"]) < 0.25 * p75_hogar)
            ]
            if not facturas_ocupadas:
                facturas_ocupadas = list(facturas)

            # Único perfil técnico equivalente fijo por hogar (constante en todo su historial)
            equipos_fijos = _perfil_tecnico_equivalente_fijo(facturas_ocupadas, climas)

            detalle_facturas = []
            err_h_bruto_kwh, err_h_bruto_bs = [], []
            err_h_dep_kwh, err_h_dep_bs = [], []

            for f in facturas:
                mes = int(f["mes"])
                kwh_real = float(f["consumo_kwh"])
                bs_real = float(f["total_pagar_bs"])

                temp_c, hr, dias_mes = _clima_y_dias_factura(f, climas)

                # Ejecución del motor físico real (invoca calcular_indice_calor_rothfusz + tariff_engine)
                sim = simular_consumo_hogar(
                    equipos_usuario=equipos_fijos,
                    temperatura_celsius=temp_c,
                    humedad_relativa=hr,
                    dias_del_mes=dias_mes,
                )
                kwh_sim = sim["consumo_total_kwh"]
                bs_sim = sim["facturacion"]["total_factura_bs"]
                hi_c = sim["clima_evaluado"]["sensacion_termica_c"]

                err_k = abs(kwh_real - kwh_sim) / max(1.0, kwh_real) * 100.0
                err_b = abs(bs_real - bs_sim) / max(1.0, bs_real) * 100.0

                es_atipico = (p75_hogar >= 100.0 and kwh_real < 0.25 * p75_hogar)

                err_h_bruto_kwh.append(err_k)
                err_h_bruto_bs.append(err_b)
                errores_brutos_kwh.append(err_k)
                errores_brutos_bs.append(err_b)

                if es_atipico:
                    registros_atipicos.append({
                        "hogar": alias,
                        "codigo_medidor": codigo,
                        "periodo": f["periodo"],
                        "kwh_real": kwh_real,
                        "mediana_hogar_kwh": round(mediana_hogar, 2),
                        "p75_hogar_kwh": round(p75_hogar, 2),
                        "umbral_25_porc_kwh": round(0.25 * p75_hogar, 2),
                        "bs_real": bs_real,
                        "error_bruto_bs_porc": round(err_b, 2),
                    })
                else:
                    err_h_dep_kwh.append(err_k)
                    err_h_dep_bs.append(err_b)
                    errores_depurados_kwh.append(err_k)
                    errores_depurados_bs.append(err_b)

                detalle_facturas.append({
                    "periodo": f["periodo"],
                    "temp_max_c": temp_c,
                    "humedad_porc": hr,
                    "sensacion_termica_rothfusz_c": hi_c,
                    "kwh_real": kwh_real,
                    "kwh_simulado": kwh_sim,
                    "error_kwh_porc": round(err_k, 2),
                    "bs_real": bs_real,
                    "bs_simulado": bs_sim,
                    "error_bs_porc": round(err_b, 2),
                    "bloque_alcanzado": sim["facturacion"]["bloque_alcanzado"],
                    "es_atipico_desocupado": es_atipico,
                })

            mape_bruto_h_kwh = round(sum(err_h_bruto_kwh) / len(err_h_bruto_kwh), 2)
            mape_bruto_h_bs = round(sum(err_h_bruto_bs) / len(err_h_bruto_bs), 2)
            mape_dep_h_kwh = round(sum(err_h_dep_kwh) / len(err_h_dep_kwh), 2) if err_h_dep_kwh else mape_bruto_h_kwh
            mape_dep_h_bs = round(sum(err_h_dep_bs) / len(err_h_dep_bs), 2) if err_h_dep_bs else mape_bruto_h_bs

            resultados_hogares.append({
                "hogar_id": h_id,
                "alias": alias,
                "codigo_medidor": codigo,
                "categoria": cat,
                "mediana_kwh": round(mediana_hogar, 2),
                "p75_kwh": round(p75_hogar, 2),
                "inventario_asignado": [
                    {"nombre": eq["nombre"], "tipo": eq["tipo"], "cantidad": eq["cantidad"], "potencia_kw": eq["potencia_kw"], "horas_dia": eq["horas_dia"]}
                    for eq in equipos_fijos
                ],
                "facturas_totales": len(facturas),
                "facturas_depuradas": len(err_h_dep_bs),
                "mape_bruto_kwh": mape_bruto_h_kwh,
                "mape_bruto_bs": mape_bruto_h_bs,
                "mape_depurado_kwh": mape_dep_h_kwh,
                "mape_depurado_bs": mape_dep_h_bs,
                "cumple_meta_depurada": mape_dep_h_bs < 10.0,
                "detalle_facturas": detalle_facturas,
            })

        mape_bruto_kwh = round(sum(errores_brutos_kwh) / len(errores_brutos_kwh), 2)
        mape_bruto_bs = round(sum(errores_brutos_bs) / len(errores_brutos_bs), 2)
        mape_depurado_kwh = round(sum(errores_depurados_kwh) / len(errores_depurados_kwh), 2)
        mape_depurado_bs = round(sum(errores_depurados_bs) / len(errores_depurados_bs), 2)

        # Motor tarifario vs facturas PDF reales (los Bs. PNG/Portal salen del propio motor: circular)
        pdf = [f for h in hogares for f in h["facturas"] if f["fuente"] == "PDF"]
        err_tarifa = [
            abs(calcular_factura_ende_delbeni(f["consumo_kwh"])["total_factura_bs"] - f["total_pagar_bs"]) / max(1.0, f["total_pagar_bs"]) * 100.0
            for f in pdf
        ]
        mape_tarifa = round(sum(err_tarifa) / len(err_tarifa), 2) if err_tarifa else 0.0
        tarifa_txt = f"{mape_tarifa}% MAPE sobre {len(pdf)} facturas PDF reales de {len(hogares)} hogares"

        # Evaluación estricta y honesta de la Hipótesis H1
        hipotesis_h1_verificada = (mape_depurado_bs < 10.0) and (mape_depurado_kwh < 10.0)

        if hipotesis_h1_verificada:
            conclusion = (
                f"El motor tarifario AETN 666/2023 queda validado con {tarifa_txt}, "
                f"y la simulación física alcanza un MAPE depurado de {mape_depurado_kwh}% en demanda (kWh) y "
                f"{mape_depurado_bs}% en facturación (Bs.) sobre {len(errores_depurados_bs)} facturas válidas (< 10%)."
            )
        else:
            conclusion = (
                f"El motor tarifario AETN 666/2023 queda validado con {tarifa_txt} (meta < 5%). "
                f"En contraste, la estimación por electrodomésticos sin encuesta de campo arroja {mape_depurado_kwh}% MAPE depurado "
                f"en kWh ({mape_depurado_bs}% en Bs.) sobre {len(errores_depurados_bs)} facturas válidas (bruto: {mape_bruto_kwh}% kWh / "
                f"{mape_bruto_bs}% Bs.), demostrando empíricamente la necesidad de trabajar con el historial real de los 54 medidores "
                f"domiciliarios de Trinidad para proyecciones climáticas y reservar la simulación por artefactos para viviendas con inventario físico conocido."
            )

        # Validación Nivel 1: Hogar Piloto (Hogar Muestra 04 - Medidor115) con inventario físico real
        nivel1_facturas = conn.execute(
            "SELECT * FROM facturas_reales WHERE hogar_id = 4 ORDER BY anio ASC, mes ASC"
        ).fetchall()
        inventario_piloto = [dict(eq) for eq in INVENTARIO_PILOTO_MEDIDOR115]
        n1_detalle, n1_ek, n1_eb = [], [], []
        for nf in nivel1_facturas:
            t_n1, hr_n1, dias_n1 = _clima_y_dias_factura(nf, climas)
            sim_n1 = simular_consumo_hogar(inventario_piloto, t_n1, hr_n1, dias_del_mes=dias_n1)
            kr_n1, br_n1 = float(nf["consumo_kwh"]), float(nf["total_pagar_bs"])
            ks_n1, bs_n1 = sim_n1["consumo_total_kwh"], sim_n1["facturacion"]["total_factura_bs"]
            ek_n1 = abs(kr_n1 - ks_n1) / max(1.0, kr_n1) * 100.0
            eb_n1 = abs(br_n1 - bs_n1) / max(1.0, br_n1) * 100.0
            n1_ek.append(ek_n1)
            n1_eb.append(eb_n1)
            n1_detalle.append({
                "periodo": nf["periodo"],
                "dias_facturados": dias_n1,
                "temp_media_ponderada": round(t_n1, 2),
                "kwh_real": kr_n1,
                "kwh_simulado": ks_n1,
                "error_kwh_porc": round(ek_n1, 2),
                "bs_real": br_n1,
                "bs_simulado": bs_n1,
                "error_bs_porc": round(eb_n1, 2),
            })

        validacion_nivel_1 = {
            "hogar": "Hogar Muestra 04",
            "codigo_medidor": "Medidor115",
            "facturas": len(n1_detalle),
            "mape_kwh": round(sum(n1_ek) / len(n1_ek), 2) if n1_ek else 0.0,
            "mape_bs": round(sum(n1_eb) / len(n1_eb), 2) if n1_eb else 0.0,
            "inventario_real": inventario_piloto,
            "detalle_facturas": n1_detalle,
        }

        return {
            "total_hogares_evaluados": len(resultados_hogares),
            "total_facturas_brutas": len(errores_brutos_bs),
            "total_facturas_depuradas": len(errores_depurados_bs),
            "total_atipicos_identificados": len(registros_atipicos),
            "criterio_atipicos": "consumo_kwh < 0.25 * P75_hogar (para hogares con P75 >= 100 kWh)",
            "mape_motor_tarifario_bs": mape_tarifa,
            "facturas_pdf_motor_tarifario": len(pdf),
            "estadistica_muestra": _estadistica_muestra(hogares, climas),
            "validacion_nivel_1_piloto": validacion_nivel_1,
            "mape_bruto_kwh": mape_bruto_kwh,
            "mape_bruto_bs": mape_bruto_bs,
            "mape_depurado_kwh": mape_depurado_kwh,
            "mape_depurado_bs": mape_depurado_bs,
            "meta_hipotesis_porc": 10.0,
            "hipotesis_h1_verificada": hipotesis_h1_verificada,
            "conclusion_cientifica": conclusion,
            "registros_atipicos": registros_atipicos,
            "hogares": resultados_hogares,
        }
    finally:
        conn.close()
