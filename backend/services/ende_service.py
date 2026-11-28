"""
Servicio de consulta y simulación climática sobre el histórico real de 30 medidores ENDE DELBENI
(tablas medidores_ende e historico_ende_mensual).
"""
import hashlib
import random
from typing import Any, Dict, List, Optional, Tuple
from backend.database.connection import get_connection
from backend.services.climate_engine import calcular_indice_calor_rothfusz
from backend.services.tariff_engine import calcular_factura_ende_delbeni


def listar_medidores_ende() -> List[Dict[str, Any]]:
    """Retorna los 30 medidores anonimizados junto con el resumen de su historial."""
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
                COUNT(h.id) AS total_meses,
                ROUND(AVG(h.consumo_kwh), 1) AS promedio_kwh,
                ROUND(AVG(h.total_pagar_bs), 2) AS promedio_bs
            FROM medidores_ende m
            LEFT JOIN historico_ende_mensual h ON h.medidor_id = m.id
            GROUP BY m.id, m.codigo_consumidor, m.numero_medidor, m.zona_direccion, m.ciudad, m.categoria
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
                "total_meses": int(r["total_meses"] or 0),
                "promedio_kwh": float(r["promedio_kwh"] or 0.0),
                "promedio_bs": float(r["promedio_bs"] or 0.0),
            }
            for r in rows
        ]
    finally:
        conn.close()


def obtener_historico_medidor_ende(codigo_consumidor: str) -> Optional[Dict[str, Any]]:
    """Retorna la ficha del medidor y la lista cronológica de sus registros mensuales."""
    conn = get_connection()
    try:
        med = conn.execute(
            "SELECT * FROM medidores_ende WHERE codigo_consumidor = ? LIMIT 1",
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

        registros = [
            {
                "periodo": r["periodo"],
                "mes": int(r["mes"]),
                "anio": int(r["anio"]),
                "consumo_kwh": round(float(r["consumo_kwh"]), 2),
                "importe_energia_bs": round(float(r["importe_energia_bs"]), 2),
                "tasa_alumbrado_bs": round(float(r["tasa_alumbrado_bs"]), 2),
                "tasa_aseo_bs": round(float(r["tasa_aseo_bs"]), 2),
                "total_pagar_bs": round(float(r["total_pagar_bs"]), 2),
                "origen": "Factura PDF" if r["fuente"] == "PDF" else "PNG + Motor Tarifario",
            }
            for r in regs
        ]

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
) -> Tuple[bool, Dict[str, Any], float]:
    """Calcula el consumo mensual proyectado aplicando sensibilidad térmica Rothfusz."""
    conn = get_connection()
    try:
        clima_base_row = conn.execute(
            "SELECT temp_media, humedad_relativa_prom FROM escenarios_climaticos WHERE mes_numero = ? LIMIT 1",
            (mes_base,),
        ).fetchone()
    finally:
        conn.close()

    temp_base = float(clima_base_row["temp_media"]) if clima_base_row else 27.0
    hr_base = float(clima_base_row["humedad_relativa_prom"]) if clima_base_row else 75.0

    hi_base = calcular_indice_calor_rothfusz(temp_base, hr_base)["sensacion_termica_c"]
    clima_obj = calcular_indice_calor_rothfusz(temperatura_c, humedad_pct)
    hi_obj = clima_obj["sensacion_termica_c"]

    mismo_clima = (
        abs(temperatura_c - temp_base) < 0.05
        and abs(humedad_pct - hr_base) < 0.5
        and (mes_objetivo is None or mes_objetivo == mes_base)
    )

    if mismo_clima:
        consumo_simulado_kwh = round(float(consumo_base_kwh), 1)
    else:
        delta_hi = hi_obj - hi_base
        factor_termico = max(0.45, min(2.20, 1.0 + 0.60 * 0.045 * delta_hi))
        consumo_simulado_kwh = round(max(0.0, float(consumo_base_kwh) * factor_termico), 1)

    return mismo_clima, clima_obj, consumo_simulado_kwh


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
    mismo_clima, clima_obj, consumo_simulado_kwh = _proyectar_consumo_termico(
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
    variacion_pct: float = 12.0,
    total_base_bs: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Proyecta el consumo mensual con Rothfusz y lo distribuye en 30 días de forma determinista
    garantizando que la suma exacta de los 30 días coincida con consumo_proyectado_mensual_kwh.
    """
    mismo_clima, clima_obj, consumo_mensual_kwh = _proyectar_consumo_termico(
        consumo_base_kwh=consumo_base_kwh,
        mes_base=mes_base,
        temperatura_c=temperatura_c,
        humedad_pct=humedad_pct,
        mes_objetivo=mes_objetivo,
    )

    seed_str = (
        f"{codigo_consumidor}|{periodo_base}|{mes_objetivo or 'custom'}|"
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

    for i in range(30):
        acum_kwh = round(acum_kwh + consumos_dia[i], 2)
        fact_acum = calcular_factura_ende_delbeni(acum_kwh)
        dias_detalle.append({
            "dia": i + 1,
            "temperatura_c": temps_dia[i],
            "consumo_kwh": consumos_dia[i],
            "acumulado_kwh": acum_kwh,
            "costo_acumulado_bs": fact_acum["total_factura_bs"],
        })

    fact_final = calcular_factura_ende_delbeni(consumo_mensual_kwh)
    if total_base_bs is None:
        total_base = calcular_factura_ende_delbeni(consumo_base_kwh)["total_factura_bs"]
    else:
        total_base = float(total_base_bs)

    diferencia_kwh = round(consumo_mensual_kwh - float(consumo_base_kwh), 1)
    diferencia_bs = round(fact_final["total_factura_bs"] - total_base, 2)
    diferencia_porc = round((diferencia_bs / max(0.01, total_base)) * 100.0, 1)

    return {
        "mismo_clima_base": mismo_clima,
        "clima_evaluado": clima_obj,
        "consumo_base_kwh": round(float(consumo_base_kwh), 2),
        "consumo_proyectado_mensual_kwh": consumo_mensual_kwh,
        "promedio_diario_kwh": round(consumo_mensual_kwh / 30.0, 2),
        "diferencia_kwh": diferencia_kwh,
        "importe_energia_bs": fact_final["energia_facturada_bs"],
        "tasa_alumbrado_bs": fact_final["alumbrado_publico_bs"],
        "tasa_aseo_bs": fact_final["aseo_urbano_bs"],
        "total_pagar_bs": fact_final["total_factura_bs"],
        "diferencia_bs": diferencia_bs,
        "diferencia_porc": diferencia_porc,
        "bloque_alcanzado": fact_final["bloque_alcanzado"],
        "dias": dias_detalle,
    }
