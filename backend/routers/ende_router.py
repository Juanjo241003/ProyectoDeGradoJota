"""
Router FastAPI para el Módulo Histórico ENDE (54 medidores válidos y simulación climática directa).
"""
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.services.ende_service import (
    listar_medidores_ende,
    obtener_historico_medidor_ende,
    resumen_distrital_ende,
    simular_diario_ende,
    simular_escenario_ende,
)

router = APIRouter(prefix="/api/ende", tags=["Histórico ENDE"])


class EndeSimularEscenarioRequest(BaseModel):
    consumo_base_kwh: float = Field(..., ge=0.0)
    mes_base: int = Field(..., ge=1, le=12)
    mes_objetivo: Optional[int] = Field(default=None, ge=1, le=12)
    anio_objetivo: Optional[int] = Field(default=None, ge=2025, le=2035)
    temperatura_c: float = Field(..., ge=10.0, le=50.0)
    humedad_pct: float = Field(..., ge=10.0, le=100.0)
    total_base_bs: Optional[float] = Field(default=None, ge=0.0)


@router.get("/medidores")
def get_medidores_ende():
    """Devuelve los 54 medidores válidos de medidores_ende junto con su resumen histórico."""
    return listar_medidores_ende()


@router.get("/resumen-distrital")
def get_resumen_distrital():
    """Métricas agregadas de los 8 Distritos Urbanos de Trinidad (sin datos individuales)."""
    return resumen_distrital_ende()


@router.get("/medidores/{codigo_consumidor}/historico")
def get_historico_medidor_ende(codigo_consumidor: str):
    """Devuelve la ficha del medidor y la lista cronológica de sus registros mensuales."""
    res = obtener_historico_medidor_ende(codigo_consumidor)
    if res is None:
        raise HTTPException(
            status_code=404,
            detail=f"Medidor con código consumidor '{codigo_consumidor}' no encontrado.",
        )
    return res


class EndeSimularDiarioRequest(BaseModel):
    codigo_consumidor: str = Field(default="MANUAL")
    periodo_base: str = Field(default="")
    consumo_base_kwh: float = Field(..., ge=0.0)
    mes_base: int = Field(..., ge=1, le=12)
    anio_base: Optional[int] = Field(default=None, ge=2000, le=2100)
    temperatura_base_c: Optional[float] = Field(default=None, ge=10.0, le=50.0)
    humedad_base_pct: Optional[float] = Field(default=None, ge=10.0, le=100.0)
    mes_objetivo: Optional[int] = Field(default=None, ge=1, le=12)
    anio_objetivo: Optional[int] = Field(default=None, ge=2025, le=2035)
    temperatura_c: float = Field(..., ge=10.0, le=50.0)
    humedad_pct: float = Field(..., ge=10.0, le=100.0)
    variacion_pct: float = Field(default=12.0, ge=0.0, le=45.0)
    total_base_bs: Optional[float] = Field(default=None, ge=0.0)
    importe_energia_base_bs: Optional[float] = Field(default=None, ge=0.0)
    tasa_alumbrado_base_bs: Optional[float] = Field(default=None, ge=0.0)
    tasa_aseo_base_bs: Optional[float] = Field(default=None, ge=0.0)
    modo_manual: bool = False
    tarifa_dignidad: bool = False
    total_base_manual_bs: Optional[float] = Field(default=None, ge=0.0)


@router.post("/simular-diario")
def post_simular_diario_ende(req: EndeSimularDiarioRequest):
    """Proyecta el consumo a 30 días de forma determinista y calcula la factura acumulada."""
    if req.modo_manual and not (1.0 <= req.consumo_base_kwh <= 5000.0):
        raise HTTPException(
            status_code=422,
            detail="En modo manual, consumo_base_kwh debe estar entre 1 y 5000 kWh.",
        )
    periodo_eff = req.periodo_base.strip() or f"{req.mes_base:02d}/{req.anio_base or 2026}"
    return simular_diario_ende(
        codigo_consumidor=req.codigo_consumidor or "MANUAL",
        periodo_base=periodo_eff,
        consumo_base_kwh=req.consumo_base_kwh,
        mes_base=req.mes_base,
        temperatura_c=req.temperatura_c,
        humedad_pct=req.humedad_pct,
        mes_objetivo=req.mes_objetivo,
        anio_objetivo=req.anio_objetivo,
        variacion_pct=req.variacion_pct,
        total_base_bs=req.total_base_bs,
        importe_energia_base_bs=req.importe_energia_base_bs,
        tasa_alumbrado_base_bs=req.tasa_alumbrado_base_bs,
        tasa_aseo_base_bs=req.tasa_aseo_base_bs,
        anio_base=req.anio_base,
        temperatura_base_c=req.temperatura_base_c,
        humedad_base_pct=req.humedad_base_pct,
        modo_manual=req.modo_manual,
        tarifa_dignidad=req.tarifa_dignidad,
        total_base_manual_bs=req.total_base_manual_bs,
    )


@router.post("/simular-escenario")
def post_simular_escenario_ende(req: EndeSimularEscenarioRequest):
    """Proyecta el consumo y la factura ENDE bajo un escenario climático dado (Rothfusz)."""
    return simular_escenario_ende(
        consumo_base_kwh=req.consumo_base_kwh,
        mes_base=req.mes_base,
        temperatura_c=req.temperatura_c,
        humedad_pct=req.humedad_pct,
        mes_objetivo=req.mes_objetivo,
        total_base_bs=req.total_base_bs,
    )
