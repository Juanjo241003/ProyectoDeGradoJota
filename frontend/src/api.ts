import type {
  EndeSimulacionDiariaResponse,
  EndeSimulacionEscenarioResponse,
  EquipoCatalogo,
  EquipoUsuario,
  EscenarioClimatico,
  HistoricoMesResponse,
  HogarHistoricoResponse,
  HogarMedidorResumen,
  MedidorEndeHistoricoResponse,
  MedidorEndeResumen,
  ResumenDistrito,
  SimulacionResponse,
  TarifaVigenteResponse,
  ValidacionMapeResponse,
} from './types';

const API_ORIGIN =
  import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8000' : '');
const API_BASE = `${API_ORIGIN}/api`;

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Error ${res.status}: ${text || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

async function fetchJsonRetry<T>(url: string, intentos = 3, pausaMs = 3000): Promise<T> {
  let ultimoError: unknown;
  for (let i = 0; i < intentos; i++) {
    try {
      return await fetchJson<T>(url);
    } catch (err) {
      ultimoError = err;
      if (i < intentos - 1) {
        await new Promise((resolve) => setTimeout(resolve, pausaMs));
      }
    }
  }
  throw ultimoError instanceof Error ? ultimoError : new Error(String(ultimoError));
}

export const api = {
  getEscenarios: () => fetchJsonRetry<EscenarioClimatico[]>(`${API_BASE}/clima/escenarios`),
  getCatalogoEquipos: () => fetchJsonRetry<EquipoCatalogo[]>(`${API_BASE}/equipos/catalogo`),
  getTarifaVigente: () => fetchJsonRetry<TarifaVigenteResponse>(`${API_BASE}/tarifas/vigente`),
  getValidacionMape: () => fetchJsonRetry<ValidacionMapeResponse>(`${API_BASE}/validacion/mape`),
  getHogares: () => fetchJsonRetry<HogarMedidorResumen[]>(`${API_BASE}/hogares`),
  getHistoricoHogar: (medidor: string) =>
    fetchJsonRetry<HogarHistoricoResponse>(`${API_BASE}/hogares/${encodeURIComponent(medidor)}/historico`),
  getHistoricoMes: (mes: number) =>
    fetchJsonRetry<HistoricoMesResponse>(`${API_BASE}/hogares/historico-mes/${mes}`),

  // Módulo Histórico ENDE (30 medidores)
  getMedidoresEnde: () => fetchJsonRetry<MedidorEndeResumen[]>(`${API_BASE}/ende/medidores`),
  getResumenDistrital: () => fetchJsonRetry<ResumenDistrito[]>(`${API_BASE}/ende/resumen-distrital`),
  getHistoricoMedidorEnde: (codigoConsumidor: string) =>
    fetchJsonRetry<MedidorEndeHistoricoResponse>(
      `${API_BASE}/ende/medidores/${encodeURIComponent(codigoConsumidor)}/historico`
    ),
  simularEscenarioEnde: (payload: {
    consumo_base_kwh: number;
    mes_base: number;
    mes_objetivo?: number | null;
    anio_objetivo?: number;
    temperatura_c: number;
    humedad_pct: number;
    total_base_bs?: number;
  }) =>
    fetchJson<EndeSimulacionEscenarioResponse>(`${API_BASE}/ende/simular-escenario`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  simularDiarioEnde: (payload: {
    codigo_consumidor: string;
    periodo_base: string;
    consumo_base_kwh: number;
    mes_base: number;
    anio_base?: number;
    temperatura_base_c?: number;
    humedad_base_pct?: number;
    mes_objetivo?: number | null;
    anio_objetivo?: number;
    temperatura_c: number;
    humedad_pct: number;
    variacion_pct?: number;
    total_base_bs?: number;
    importe_energia_base_bs?: number;
    tasa_alumbrado_base_bs?: number;
    tasa_aseo_base_bs?: number;
    modo_manual?: boolean;
    tarifa_dignidad?: boolean;
    total_base_manual_bs?: number | null;
  }) =>
    fetchJson<EndeSimulacionDiariaResponse>(`${API_BASE}/ende/simular-diario`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  ejecutarSimulacion: (payload: {
    nombre_simulacion?: string;
    temperatura_celsius: number;
    humedad_relativa: number;
    dias_mes: number;
    aplicar_tarifa_dignidad: boolean;
    equipos: Array<Omit<EquipoUsuario, 'uid'>>;
  }) =>
    fetchJson<SimulacionResponse>(`${API_BASE}/simulacion/ejecutar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  actualizarTarifas: (payload: {
    factor_indexacion?: number;
    cargo_minimo_bs?: number;
    aplica_tarifa_dignidad?: boolean;
    tasa_alumbrado_porc?: number;
    bloques?: Array<{ numero_bloque: number; costo_kwh_bs: number }>;
  }) =>
    fetchJson<{ status: string; pliego_id: number }>(`${API_BASE}/tarifas/actualizar`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
