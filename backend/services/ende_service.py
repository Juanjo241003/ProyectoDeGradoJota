"""
Servicio de consulta y simulación climática sobre el histórico real de 30 medidores ENDE DELBENI
(tablas medidores_ende e historico_ende_mensual).
"""
import hashlib
import random
from typing import Any, Dict, List, Optional, Tuple
from backend.database.connection import get_connection
from backend.services.distritos_trinidad import DISTRITOS_OFICIALES
from backend.services.climate_engine import calcular_indice_calor_rothfusz
from backend.services.tariff_engine import calcular_factura_ende_delbeni


# Diccionario climático diferenciado por (anio, mes) para Trinidad (2025 vs. 2026)
# Los meses de 2026 reflejan un incremento térmico realista (+0.8 °C a +1.5 °C) respecto a 2025.
CLIMA_HISTORICO_POR_ANIO: Dict[Tuple[int, int], Tuple[float, float]] = {
    # 2025
    (2025, 1): (26.7, 78.5),
    (2025, 2): (26.9, 77.8),
    (2025, 3): (26.2, 80.5),
    (2025, 4): (26.3, 77.5),
    (2025, 5): (22.5, 73.2),
    (2025, 6): (22.4, 74.0),
    (2025, 7): (24.0, 72.2),
    (2025, 8): (25.4, 67.5),
    (2025, 9): (25.6, 69.2),
    (2025, 10): (25.6, 73.0),
    (2025, 11): (28.6, 71.0),
    (2025, 12): (27.0, 80.0),
    # 2026 (+0.8 °C a +1.5 °C respecto a 2025)
    (2026, 1): (27.7, 79.3),
    (2026, 2): (27.9, 78.4),
    (2026, 3): (27.1, 81.7),
    (2026, 4): (27.3, 78.3),
    (2026, 5): (23.4, 74.0),
    (2026, 6): (23.4, 75.0),
    (2026, 7): (25.0, 73.0),
    (2026, 8): (26.5, 68.0),
    (2026, 9): (26.7, 70.0),
    (2026, 10): (26.7, 74.0),
    (2026, 11): (30.0, 72.4),
    (2026, 12): (28.3, 80.5),
}


def _obtener_clima_historico(anio: Optional[int], mes: int) -> Tuple[float, float]:
    """Retorna (temperatura_c, humedad_pct) para (anio, mes) con fallback a escenarios_climaticos."""
    if anio is not None and (anio, mes) in CLIMA_HISTORICO_POR_ANIO:
        return CLIMA_HISTORICO_POR_ANIO[(anio, mes)]
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT temp_media, humedad_relativa_prom FROM escenarios_climaticos WHERE mes_numero = ? LIMIT 1",
            (mes,),
        ).fetchone()
        if row:
            return float(row["temp_media"]), float(row["humedad_relativa_prom"])
    finally:
        conn.close()
    return 27.0, 75.0


def listar_medidores_ende() -> List[Dict[str, Any]]:
    """Retorna los 54 medidores válidos (valido_tesis = 1) junto con el resumen de su historial."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT
                m.id,
                m.codigo_consumidor,
                m.numero_medidor,
                m.zona_direccion,
                m.ciudad,
                m.categoria,
                m.distrito,
                COUNT(h.id) AS total_meses,
                ROUND(AVG(h.consumo_kwh), 1) AS promedio_kwh,
                ROUND(AVG(h.total_pagar_bs), 2) AS promedio_bs
            FROM medidores_ende m
            LEFT JOIN historico_ende_mensual h ON h.medidor_id = m.id
            WHERE m.valido_tesis = 1
            GROUP BY m.id
            ORDER BY CAST(m.codigo_consumidor AS INTEGER) ASC, m.id ASC
            """
        ).fetchall()
        return [
            {
                "id": int(r["id"]),
                "codigo_consumidor": r["codigo_consumidor"],
                "numero_medidor": r["numero_medidor"],
                "zona_direccion": r["zona_direccion"],
                "ciudad": r["ciudad"],
                "categoria": r["categoria"],
                "distrito": r["distrito"],
                "total_meses": int(r["total_meses"] or 0),
                "promedio_kwh": float(r["promedio_kwh"] or 0.0),
                "promedio_bs": float(r["promedio_bs"] or 0.0),
            }
            for r in rows
        ]
    finally:
        conn.close()


def resumen_distrital_ende() -> List[Dict[str, Any]]:
    """Métricas agregadas por Distrito Urbano (los 8 siempre presentes, aunque tengan 0 hogares)."""
    conn = get_connection()
    try:
        rows = {
            r["distrito"]: r
            for r in conn.execute(
                """
                SELECT m.distrito,
                       COUNT(DISTINCT m.id) AS total_hogares,
                       AVG(h.consumo_kwh) AS promedio_kwh,
                       -- importe del mes corriente: total_pagar_bs puede arrastrar deuda/mora de meses anteriores
                       AVG(h.importe_energia_bs + h.tasa_alumbrado_bs + h.tasa_aseo_bs) AS promedio_bs,
                       MAX(h.consumo_kwh) AS max_kwh,
                       100.0 * SUM(CASE WHEN h.consumo_kwh > 200 THEN 1 ELSE 0 END) / COUNT(h.id) AS pct_salto
                FROM medidores_ende m
                JOIN historico_ende_mensual h ON h.medidor_id = m.id
                WHERE m.distrito IS NOT NULL AND m.valido_tesis = 1
                GROUP BY m.distrito
                """
            )
        }
    finally:
        conn.close()
    out = []
    for nombre, otbs in DISTRITOS_OFICIALES.items():
        r = rows.get(nombre)
        out.append({
            "nombre": nombre,
            "otbs_referencia": otbs,
            "total_hogares": int(r["total_hogares"]) if r else 0,
            "promedio_kwh": round(float(r["promedio_kwh"]), 1) if r else 0.0,
            "promedio_bs": round(float(r["promedio_bs"]), 2) if r else 0.0,
            "max_kwh": round(float(r["max_kwh"]), 1) if r else 0.0,
            # % de facturas mensuales del distrito por encima de 200 kWh (Bloque 3 AETN)
            "porcentaje_salto_bloque": round(float(r["pct_salto"]), 1) if r else 0.0,
        })
    return out


def obtener_historico_medidor_ende(codigo_consumidor: str) -> Optional[Dict[str, Any]]:
    """Retorna la ficha del medidor y la lista cronológica de sus registros mensuales."""
    conn = get_connection()
    try:
        med = conn.execute(
            "SELECT * FROM medidores_ende WHERE codigo_consumidor = ? AND valido_tesis = 1 LIMIT 1",
            (codigo_consumidor.strip(),),
        ).fetchone()
        if not med:
            return None

        regs = conn.execute(
            """
            SELECT * FROM historico_ende_mensual
            WHERE medidor_id = ?
            ORDER BY anio ASC, mes ASC
            """,
            (med["id"],),
        ).fetchall()

        registros = []
        for r in regs:
            mes_i = int(r["mes"])
            anio_i = int(r["anio"])
            temp_h, hr_h = _obtener_clima_historico(anio_i, mes_i)
            hi_h = calcular_indice_calor_rothfusz(temp_h, hr_h)["sensacion_termica_c"]
            registros.append({
                "periodo": r["periodo"],
                "mes": mes_i,
                "anio": anio_i,
                "consumo_kwh": round(float(r["consumo_kwh"]), 2),
                "importe_energia_bs": round(float(r["importe_energia_bs"]), 2),
                "tasa_alumbrado_bs": round(float(r["tasa_alumbrado_bs"]), 2),
                "tasa_aseo_bs": round(float(r["tasa_aseo_bs"]), 2),
                "total_pagar_bs": round(float(r["total_pagar_bs"]), 2),
                "origen": "Factura PDF" if r["fuente"] == "PDF" else "PNG + Motor Tarifario",
                "temperatura_historica_c": round(temp_h, 1),
                "humedad_historica_pct": round(hr_h, 1),
                "sensacion_termica_historica_c": round(hi_h, 1),
            })

        return {
            "medidor": {
                "id": int(med["id"]),
                "codigo_consumidor": med["codigo_consumidor"],
                "numero_medidor": med["numero_medidor"],
                "zona_direccion": med["zona_direccion"],
                "ciudad": med["ciudad"],
                "categoria": med["categoria"],
            },
            "registros": registros,
        }
    finally:
        conn.close()


def _proyectar_consumo_termico(
    consumo_base_kwh: float,
    mes_base: int,
    temperatura_c: float,
    humedad_pct: float,
    mes_objetivo: Optional[int] = None,
    anio_base: Optional[int] = None,
    temperatura_base_c: Optional[float] = None,
    humedad_base_pct: Optional[float] = None,
) -> Tuple[bool, Dict[str, Any], float, float, float]:
    """
    Calcula el consumo mensual proyectado aplicando elasticidad térmica basada en
    el delta real de Índice de Calor de Rothfusz (HI_proyectado - HI_base).
    Retorna: (mismo_clima, clima_obj, consumo_simulado_kwh, hi_base, delta_hi).
    """
    if temperatura_base_c is not None and humedad_base_pct is not None:
        temp_base, hr_base = float(temperatura_base_c), float(humedad_base_pct)
    else:
        temp_base, hr_base = _obtener_clima_historico(anio_base, mes_base)

    hi_base = calcular_indice_calor_rothfusz(temp_base, hr_base)["sensacion_termica_c"]
    clima_obj = calcular_indice_calor_rothfusz(temperatura_c, humedad_pct)
    hi_obj = clima_obj["sensacion_termica_c"]
    delta_hi = round(hi_obj - hi_base, 2)

    mismo_clima = (
        abs(temperatura_c - temp_base) < 0.05
        and abs(humedad_pct - hr_base) < 0.5
        and abs(delta_hi) < 0.05
    )

    if mismo_clima:
        consumo_simulado_kwh = round(float(consumo_base_kwh), 1)
    else:
        factor_termico = max(0.45, min(2.20, 1.0 + 0.60 * 0.045 * delta_hi))
        consumo_simulado_kwh = round(max(0.0, float(consumo_base_kwh) * factor_termico), 1)

    return mismo_clima, clima_obj, consumo_simulado_kwh, round(hi_base, 1), delta_hi


def simular_escenario_ende(
    consumo_base_kwh: float,
    mes_base: int,
    temperatura_c: float,
    humedad_pct: float,
    mes_objetivo: Optional[int] = None,
    total_base_bs: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Aplica el ajuste térmico basado en el Índice de Calor de Rothfusz sobre un consumo
    mensual real y calcula la factura proyectada con tariff_engine.py.
    """
    mismo_clima, clima_obj, consumo_simulado_kwh, _hi_base, _delta_hi = _proyectar_consumo_termico(
        consumo_base_kwh=consumo_base_kwh,
        mes_base=mes_base,
        temperatura_c=temperatura_c,
        humedad_pct=humedad_pct,
        mes_objetivo=mes_objetivo,
    )

    fact_sim = calcular_factura_ende_delbeni(consumo_simulado_kwh)
    if total_base_bs is None:
        total_base = calcular_factura_ende_delbeni(consumo_base_kwh)["total_factura_bs"]
    else:
        total_base = float(total_base_bs)

    diferencia_kwh = round(consumo_simulado_kwh - float(consumo_base_kwh), 1)
    diferencia_bs = round(fact_sim["total_factura_bs"] - total_base, 2)
    diferencia_porc = round((diferencia_bs / max(0.01, total_base)) * 100.0, 1)

    return {
        "mismo_clima_base": mismo_clima,
        "clima_evaluado": clima_obj,
        "consumo_base_kwh": round(float(consumo_base_kwh), 1),
        "consumo_simulado_kwh": consumo_simulado_kwh,
        "diferencia_kwh": diferencia_kwh,
        "importe_energia_bs": fact_sim["energia_facturada_bs"],
        "tasa_alumbrado_bs": fact_sim["alumbrado_publico_bs"],
        "tasa_aseo_bs": fact_sim["aseo_urbano_bs"],
        "total_pagar_bs": fact_sim["total_factura_bs"],
        "diferencia_bs": diferencia_bs,
        "diferencia_porc": diferencia_porc,
        "bloque_alcanzado": fact_sim["bloque_alcanzado"],
        "advertencia_salto_bloque": fact_sim["advertencia_salto_bloque"],
        "desglose_por_bloques": fact_sim["desglose_por_bloques"],
    }


def simular_diario_ende(
    codigo_consumidor: str,
    periodo_base: str,
    consumo_base_kwh: float,
    mes_base: int,
    temperatura_c: float,
    humedad_pct: float,
    mes_objetivo: Optional[int] = None,
    anio_objetivo: Optional[int] = None,
    variacion_pct: float = 12.0,
    total_base_bs: Optional[float] = None,
    importe_energia_base_bs: Optional[float] = None,
    tasa_alumbrado_base_bs: Optional[float] = None,
    tasa_aseo_base_bs: Optional[float] = None,
    anio_base: Optional[int] = None,
    temperatura_base_c: Optional[float] = None,
    humedad_base_pct: Optional[float] = None,
    modo_manual: bool = False,
    tarifa_dignidad: bool = False,
    total_base_manual_bs: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Proyecta el consumo mensual con Rothfusz y lo distribuye en 30 días de forma determinista
    garantizando que la suma exacta de los 30 días coincida con consumo_proyectado_mensual_kwh.
    """
    if temperatura_base_c is not None and humedad_base_pct is not None:
        temp_base_eff, hr_base_eff = float(temperatura_base_c), float(humedad_base_pct)
    else:
        temp_base_eff, hr_base_eff = _obtener_clima_historico(anio_base, mes_base)

    mismo_clima, clima_obj, consumo_mensual_kwh, hi_base, delta_hi = _proyectar_consumo_termico(
        consumo_base_kwh=consumo_base_kwh,
        mes_base=mes_base,
        temperatura_c=temperatura_c,
        humedad_pct=humedad_pct,
        mes_objetivo=mes_objetivo,
        anio_base=anio_base,
        temperatura_base_c=temp_base_eff,
        humedad_base_pct=hr_base_eff,
    )

    seed_str = (
        f"{codigo_consumidor}|{periodo_base}|{anio_objetivo or 'auto'}|{mes_objetivo or 'custom'}|"
        f"{temperatura_c:.1f}|{humedad_pct:.0f}|{variacion_pct:.1f}"
    )
    seed_int = int(hashlib.sha256(seed_str.encode("utf-8")).hexdigest()[:16], 16)
    rng = random.Random(seed_int)

    frac_var = max(0.0, min(0.45, float(variacion_pct) / 100.0))
    pesos: List[float] = []
    temps_dia: List[float] = []
    for _ in range(30):
        delta_t_dia = rng.uniform(-1.6, 1.6)
        t_dia = round(max(10.0, min(48.0, temperatura_c + delta_t_dia)), 1)
        temps_dia.append(t_dia)
        peso = max(0.25, 1.0 + rng.uniform(-frac_var, frac_var) + (delta_t_dia * 0.02))
        pesos.append(peso)

    suma_pesos = sum(pesos) or 30.0
    dias_detalle: List[Dict[str, Any]] = []
    acum_kwh = 0.0
    consumos_dia: List[float] = []

    for i in range(30):
        if i < 29:
            c_dia = round(consumo_mensual_kwh * (pesos[i] / suma_pesos), 2)
        else:
            c_dia = round(max(0.0, consumo_mensual_kwh - sum(consumos_dia)), 2)
        consumos_dia.append(c_dia)

    usa_dignidad = tarifa_dignidad if modo_manual else None
    fact_base = calcular_factura_ende_delbeni(consumo_base_kwh, aplicar_tarifa_dignidad=usa_dignidad)
    fact_final = calcular_factura_ende_delbeni(consumo_mensual_kwh, aplicar_tarifa_dignidad=usa_dignidad)

    if modo_manual:
        total_base = (
            float(total_base_manual_bs)
            if total_base_manual_bs is not None and total_base_manual_bs > 0
            else fact_base["total_factura_bs"]
        )
    else:
        total_base = float(total_base_bs) if total_base_bs is not None else fact_base["total_factura_bs"]

    hi_proyectado = round(float(clima_obj["sensacion_termica_c"]), 1)
    diferencia_kwh = round(consumo_mensual_kwh - float(consumo_base_kwh), 1)

    # Delta tarifario consistente AETN 666/2023 respecto al mismo motor tarifario
    delta_energia = round(fact_final["energia_facturada_bs"] - fact_base["energia_facturada_bs"], 2)
    delta_alumbrado = round(fact_final["alumbrado_publico_bs"] - fact_base["alumbrado_publico_bs"], 2)
    delta_aseo = round(fact_final["aseo_urbano_bs"] - fact_base["aseo_urbano_bs"], 2)
    diferencia_bs = round(fact_final["total_factura_bs"] - fact_base["total_factura_bs"], 2)

    if modo_manual:
        energia_proy_bs = fact_final["energia_facturada_bs"]
        alumbrado_proy_bs = fact_final["alumbrado_publico_bs"]
        aseo_proy_bs = fact_final["aseo_urbano_bs"]
        total_proy_bs = (
            round(total_base + diferencia_bs, 2)
            if total_base_manual_bs is not None and total_base_manual_bs > 0
            else fact_final["total_factura_bs"]
        )
    else:
        energia_proy_bs = (
            round(float(importe_energia_base_bs) + delta_energia, 2)
            if importe_energia_base_bs is not None
            else fact_final["energia_facturada_bs"]
        )
        alumbrado_proy_bs = (
            round(float(tasa_alumbrado_base_bs) + delta_alumbrado, 2)
            if tasa_alumbrado_base_bs is not None
            else fact_final["alumbrado_publico_bs"]
        )
        aseo_proy_bs = (
            round(float(tasa_aseo_base_bs) + delta_aseo, 2)
            if tasa_aseo_base_bs is not None
            else fact_final["aseo_urbano_bs"]
        )
        total_proy_bs = round(total_base + diferencia_bs, 2) if total_base_bs is not None else fact_final["total_factura_bs"]
    diferencia_porc = round((diferencia_bs / max(0.01, total_base)) * 100.0, 1)

    # Detalle diario: solo Importe Energía AETN 666/2023 (sin Alumbrado ni Aseo), sobre el acumulado exacto.
    # Factor de calibración para que el Día 30 cuadre con el Importe Energía del resumen (factura real + delta).
    calib = energia_proy_bs / fact_final["energia_facturada_bs"] if fact_final["energia_facturada_bs"] > 0 else 1.0
    for i in range(30):
        acum_kwh = consumo_mensual_kwh if i == 29 else acum_kwh + consumos_dia[i]
        energia_acum = (
            energia_proy_bs if i == 29
            else calcular_factura_ende_delbeni(acum_kwh, aplicar_tarifa_dignidad=usa_dignidad)["energia_facturada_bs"] * calib
        )
        dias_detalle.append({
            "dia": i + 1,
            "temperatura_c": temps_dia[i],
            "consumo_kwh": consumos_dia[i],
            "acumulado_kwh": acum_kwh,
            "costo_acumulado_bs": energia_acum,
        })

    if mismo_clima:
        explicacion = "Escenario base: mismo clima histórico del periodo seleccionado."
    else:
        signo_hi = "+" if delta_hi >= 0 else ""
        explicacion = (
            f"Variación térmica de {signo_hi}{delta_hi:.1f} °C en Sensación Térmica Rothfusz "
            f"({hi_base:.1f} °C → {hi_proyectado:.1f} °C)."
        )
        if fact_final["bloque_alcanzado"] != fact_base["bloque_alcanzado"]:
            explicacion += (
                f" Salto de bloque tarifario: de {fact_base['bloque_alcanzado']} "
                f"a {fact_final['bloque_alcanzado']}."
            )

    return {
        "mismo_clima_base": mismo_clima,
        "clima_evaluado": clima_obj,
        "temperatura_base_c": round(temp_base_eff, 1),
        "humedad_base_pct": round(hr_base_eff, 1),
        "sensacion_termica_base_c": hi_base,
        "sensacion_termica_proyectada_c": hi_proyectado,
        "delta_sensacion_termica_c": delta_hi,
        "consumo_base_kwh": round(float(consumo_base_kwh), 2),
        "consumo_proyectado_mensual_kwh": consumo_mensual_kwh,
        "promedio_diario_kwh": round(consumo_mensual_kwh / 30.0, 2),
        "base_energia_bs": fact_base["energia_facturada_bs"],
        "base_alumbrado_bs": fact_base["alumbrado_publico_bs"],
        "base_aseo_bs": fact_base["aseo_urbano_bs"],
        "base_total_bs": round(total_base, 2),
        "delta_kwh": diferencia_kwh,
        "delta_bs": diferencia_bs,
        "delta_pct": diferencia_porc,
        "diferencia_kwh": diferencia_kwh,
        "importe_energia_bs": energia_proy_bs,
        "tasa_alumbrado_bs": alumbrado_proy_bs,
        "tasa_aseo_bs": aseo_proy_bs,
        "total_pagar_bs": total_proy_bs,
        "diferencia_bs": diferencia_bs,
        "diferencia_porc": diferencia_porc,
        "bloque_alcanzado": fact_final["bloque_alcanzado"],
        "explicacion_termica": explicacion,
        "dias": dias_detalle,
    }
