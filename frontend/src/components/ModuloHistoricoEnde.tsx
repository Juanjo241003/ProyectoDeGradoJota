import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CloudSnow,
  Droplets,
  Flame,
  Gauge,
  MapPin,
  Receipt,
  RotateCcw,
  Thermometer,
} from 'lucide-react';
import { api } from '../api';
import type {
  EndeSimulacionEscenarioResponse,
  EscenarioClimatico,
  MedidorEndeHistoricoResponse,
  MedidorEndeResumen,
  RegistroEndeMensual,
} from '../types';

interface Props {
  escenarios: EscenarioClimatico[];
  refreshKey?: number;
}

const MESES_CORTO: Record<number, string> = {
  1: 'Ene', 2: 'Feb', 3: 'Mar', 4: 'Abr',
  5: 'May', 6: 'Jun', 7: 'Jul', 8: 'Ago',
  9: 'Sep', 10: 'Oct', 11: 'Nov', 12: 'Dic',
};

export function ModuloHistoricoEnde({ escenarios, refreshKey = 0 }: Props) {
  const [medidores, setMedidores] = useState<MedidorEndeResumen[]>([]);
  const [codigoSel, setCodigoSel] = useState<string>('');
  const [historico, setHistorico] = useState<MedidorEndeHistoricoResponse | null>(null);
  const [periodoSel, setPeriodoSel] = useState<string>('');
  const [cargandoMed, setCargandoMed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado Panel 2 (sincronizado con el mes seleccionado en Panel 1)
  const [mesClima, setMesClima] = useState<number | null>(9);
  const [temperatura, setTemperatura] = useState<number>(26.7);
  const [humedad, setHumedad] = useState<number>(70.0);

  // Estado Panel 3 (proyección climática)
  const [proyeccion, setProyeccion] = useState<EndeSimulacionEscenarioResponse | null>(null);
  const [cargandoSim, setCargandoSim] = useState(false);

  // Cargar lista de 30 medidores
  useEffect(() => {
    api
      .getMedidoresEnde()
      .then((list) => {
        setMedidores(list);
        if (list.length > 0 && !codigoSel) {
          setCodigoSel(list[0].codigo_consumidor);
        }
        setErrorMsg(null);
      })
      .catch((err) => setErrorMsg(`Error cargando medidores ENDE: ${String(err)}`));
  }, []);

  // Cargar histórico al cambiar medidor
  useEffect(() => {
    if (!codigoSel) return;
    setCargandoMed(true);
    api
      .getHistoricoMedidorEnde(codigoSel)
      .then((res) => {
        setHistorico(res);
        if (res.registros.length > 0) {
          // Seleccionar preferentemente el mes con factura PDF o el más reciente
          const pdfReg = res.registros.find((r) => r.origen === 'Factura PDF');
          const inicial = pdfReg || res.registros[res.registros.length - 1];
          setPeriodoSel(inicial.periodo);
        } else {
          setPeriodoSel('');
        }
        setErrorMsg(null);
      })
      .catch((err) => setErrorMsg(`Error cargando histórico: ${String(err)}`))
      .finally(() => setCargandoMed(false));
  }, [codigoSel]);

  const registroActivo: RegistroEndeMensual | null =
    historico?.registros.find((r) => r.periodo === periodoSel) ||
    historico?.registros[0] ||
    null;

  // Sincronizar automáticamente Panel 2 cuando cambia el mes seleccionado en Panel 1
  const sincronizarClimaConMes = (mesNum: number) => {
    const esc = escenarios.find((e) => e.mes_numero === mesNum);
    setMesClima(mesNum);
    if (esc) {
      setTemperatura(esc.temp_media);
      setHumedad(esc.humedad_relativa_prom);
    }
  };

  useEffect(() => {
    if (registroActivo && escenarios.length > 0) {
      sincronizarClimaConMes(registroActivo.mes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registroActivo?.periodo, escenarios.length]);

  // Ejecutar simulación de escenario en Panel 3
  useEffect(() => {
    if (!registroActivo) return;
    const timer = setTimeout(() => {
      setCargandoSim(true);
      api
        .simularEscenarioEnde({
          consumo_base_kwh: registroActivo.consumo_kwh,
          mes_base: registroActivo.mes,
          mes_objetivo: mesClima,
          temperatura_c: temperatura,
          humedad_pct: humedad,
          total_base_bs: registroActivo.total_pagar_bs,
        })
        .then((res) => {
          setProyeccion(res);
          setErrorMsg(null);
        })
        .catch((err) => setErrorMsg(`Error en proyección climática: ${String(err)}`))
        .finally(() => setCargandoSim(false));
    }, 140);
    return () => clearTimeout(timer);
  }, [registroActivo, mesClima, temperatura, humedad, refreshKey]);

  const maxKwhMedidor = Math.max(
    1,
    ...(historico?.registros.map((r) => r.consumo_kwh) || [1])
  );

  const clima = proyeccion?.clima_evaluado;
  const riesgoColor =
    clima?.nivel_riesgo === 'Peligro Extremo' || clima?.nivel_riesgo === 'Peligro'
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
      : clima?.nivel_riesgo === 'Precaución Extrema'
      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
      : clima?.nivel_riesgo === 'Precaución'
      ? 'bg-yellow-500/15 border-yellow-500/40 text-yellow-200'
      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300';

  const varPositiva = (proyeccion?.diferencia_bs ?? 0) > 0.01;
  const varNegativa = (proyeccion?.diferencia_bs ?? 0) < -0.01;

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="bg-rose-500/15 border border-rose-500/40 text-rose-200 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* PANEL 1: Medidor y Mes (SIN electrodomésticos) */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-lg">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Panel 1
            </span>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Gauge className="w-5 h-5 text-cyan-400" />
              Medidor y Mes (Histórico ENDE)
            </h2>
          </div>

          {/* Selector de Medidor */}
          <div className="space-y-2">
            <label htmlFor="ende-medidor-select" className="text-xs font-medium text-slate-300 block">
              Seleccionar Medidor ({medidores.length} registrados)
            </label>
            <select
              id="ende-medidor-select"
              value={codigoSel}
              onChange={(e) => setCodigoSel(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              {medidores.map((m) => (
                <option key={m.codigo_consumidor} value={m.codigo_consumidor}>
                  Medidor {m.numero_medidor} (Cód. {m.codigo_consumidor}) · {m.zona_direccion}
                </option>
              ))}
            </select>
          </div>

          {/* Ficha limpia del Medidor */}
          {historico && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">N° de Medidor:</span>
                <span className="font-bold text-cyan-300">
                  {historico.medidor.numero_medidor}{' '}
                  <span className="text-slate-400 font-normal">(Cód. {historico.medidor.codigo_consumidor})</span>
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Ciudad / Categoría:</span>
                <span className="text-slate-100 font-medium">
                  {historico.medidor.ciudad} · {historico.medidor.categoria}
                </span>
              </div>
              <div className="flex items-start justify-between gap-2 pt-1 border-t border-slate-800/70">
                <span className="text-slate-400 flex items-center gap-1 shrink-0">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400" /> Zona:
                </span>
                <span className="text-slate-200 text-right">{historico.medidor.zona_direccion}</span>
              </div>
            </div>
          )}

          {/* Selector de Mes del Medidor */}
          {historico && historico.registros.length > 0 && (
            <div className="space-y-1.5">
              <label htmlFor="ende-mes-select" className="text-xs font-medium text-slate-300 block">
                Mes del Historial ({historico.registros.length} periodos)
              </label>
              <select
                id="ende-mes-select"
                value={periodoSel}
                onChange={(e) => setPeriodoSel(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              >
                {historico.registros.map((r) => (
                  <option key={r.periodo} value={r.periodo}>
                    {MESES_CORTO[r.mes] || r.mes}/{r.anio} ({r.periodo}) — {r.consumo_kwh.toFixed(0)} kWh · Bs.{' '}
                    {r.total_pagar_bs.toFixed(2)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Tarjeta destacada del Mes Seleccionado */}
          {cargandoMed ? (
            <p className="text-xs text-cyan-400 animate-pulse py-4 text-center">Cargando medidor...</p>
          ) : (
            registroActivo && (
              <div className="bg-gradient-to-br from-cyan-500/15 to-slate-950 border border-cyan-500/35 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                    Mes {registroActivo.periodo}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      registroActivo.origen === 'Factura PDF'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {registroActivo.origen}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] text-slate-400">Consumo</p>
                    <p className="text-2xl font-extrabold text-white">
                      {registroActivo.consumo_kwh.toFixed(0)}{' '}
                      <span className="text-xs font-normal text-cyan-300">kWh</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-400">Total a Pagar</p>
                    <p className="text-2xl font-extrabold text-emerald-400">
                      Bs. {registroActivo.total_pagar_bs.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-center">
                  <div className="bg-slate-950/70 rounded-lg p-2">
                    <p className="text-[10px] text-slate-400">Energía</p>
                    <p className="text-xs font-bold text-slate-100">
                      Bs. {registroActivo.importe_energia_bs.toFixed(2)}
                    </p>
                  </div>
                  <div className="bg-slate-950/70 rounded-lg p-2">
                    <p className="text-[10px] text-slate-400">Alumbrado</p>
                    <p className="text-xs font-bold text-slate-100">
                      Bs. {registroActivo.tasa_alumbrado_bs.toFixed(2)}
                    </p>
                  </div>
                  <div className="bg-slate-950/70 rounded-lg p-2">
                    <p className="text-[10px] text-slate-400">Aseo Urbano</p>
                    <p className="text-xs font-bold text-slate-100">
                      Bs. {registroActivo.tasa_aseo_bs.toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>
            )
          )}

          {/* Gráfico de barras compacto interactivo del historial */}
          {historico && historico.registros.length > 0 && (
            <div className="border-t border-slate-800 pt-3">
              <p className="text-xs font-medium text-slate-400 mb-2 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-cyan-400" />
                Historial mensual (haz clic en una barra)
              </p>
              <div className="flex items-end gap-1 h-28 bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 overflow-x-auto">
                {historico.registros.map((r) => {
                  const activo = r.periodo === registroActivo?.periodo;
                  const hPct = Math.max(8, Math.round((r.consumo_kwh / maxKwhMedidor) * 100));
                  return (
                    <button
                      key={r.periodo}
                      type="button"
                      onClick={() => setPeriodoSel(r.periodo)}
                      title={`${r.periodo}: ${r.consumo_kwh} kWh · Bs. ${r.total_pagar_bs.toFixed(2)}`}
                      className="flex-1 min-w-[20px] h-full flex flex-col items-center justify-end gap-1 group cursor-pointer"
                    >
                      <span
                        className={`text-[9px] leading-none ${
                          activo ? 'text-cyan-300 font-bold' : 'text-slate-500 group-hover:text-slate-300'
                        }`}
                      >
                        {r.consumo_kwh.toFixed(0)}
                      </span>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t transition-all ${
                            activo
                              ? 'bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.45)]'
                              : 'bg-slate-700 group-hover:bg-slate-500'
                          }`}
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span
                        className={`text-[9px] leading-none ${
                          activo ? 'text-cyan-300 font-bold' : 'text-slate-500'
                        }`}
                      >
                        {MESES_CORTO[r.mes] || r.mes}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* PANEL 2: Escenario Climático (Sincronizado con Panel 1) */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Panel 2
              </span>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Thermometer className="w-5 h-5 text-amber-400" />
                Escenario Climático (Trinidad)
              </h2>
            </div>
            {cargandoSim && (
              <span className="text-xs text-cyan-400 animate-pulse">Proyectando...</span>
            )}
          </div>

          <p className="text-xs text-slate-400">
            Sincronizado con el mes del Panel 1. Cambia el mes, aplica un evento extremo o ajusta la temperatura para proyectar el impacto en la factura.
          </p>

          {/* Selector de 12 meses */}
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
            {escenarios.map((esc) => {
              const active = mesClima === esc.mes_numero;
              return (
                <button
                  key={esc.id}
                  type="button"
                  onClick={() => sincronizarClimaConMes(esc.mes_numero)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div>{esc.mes_nombre.slice(0, 3)}</div>
                  <div className="text-[10px] text-slate-400">{esc.temp_media}°C</div>
                </button>
              );
            })}
          </div>

          {/* Presets climáticos */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMesClima(null);
                setTemperatura(23.4);
                setHumedad(75);
              }}
              className="text-xs px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-300 hover:bg-sky-500/25 flex items-center gap-1 cursor-pointer"
            >
              <CloudSnow className="w-3.5 h-3.5" /> Surazo (23.4°C)
            </button>
            <button
              type="button"
              onClick={() => {
                setMesClima(null);
                setTemperatura(38.0);
                setHumedad(70);
              }}
              className="text-xs px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-300 hover:bg-orange-500/25 flex items-center gap-1 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" /> Ola de Calor 38°C
            </button>
            <button
              type="button"
              onClick={() => {
                setMesClima(null);
                setTemperatura(41.3);
                setHumedad(70);
              }}
              className="text-xs px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 flex items-center gap-1 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" /> Ola Extrema 41.3°C
            </button>
            {registroActivo && proyeccion && !proyeccion.mismo_clima_base && (
              <button
                type="button"
                onClick={() => sincronizarClimaConMes(registroActivo.mes)}
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Restaurar mes real
              </button>
            )}
          </div>

          {/* Sliders */}
          <div className="space-y-3 bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Thermometer className="w-3.5 h-3.5 text-amber-400" /> Temperatura ambiente
                </span>
                <span className="font-bold text-amber-300">{temperatura.toFixed(1)} °C</span>
              </div>
              <input
                type="range"
                min={14}
                max={43}
                step={0.1}
                value={temperatura}
                onChange={(e) => {
                  setMesClima(null);
                  setTemperatura(Number(e.target.value));
                }}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-cyan-400" /> Humedad relativa
                </span>
                <span className="font-bold text-cyan-300">{humedad.toFixed(0)} %</span>
              </div>
              <input
                type="range"
                min={35}
                max={95}
                step={1}
                value={humedad}
                onChange={(e) => {
                  setMesClima(null);
                  setHumedad(Number(e.target.value));
                }}
                className="w-full accent-cyan-400"
              />
            </div>

            {registroActivo && (
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/70">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-indigo-400" /> Mes base evaluado:
                </span>
                <span className="text-indigo-300 font-semibold">{registroActivo.periodo}</span>
              </div>
            )}
          </div>

          {/* Resultado Rothfusz */}
          {clima && (
            <div className={`rounded-xl border p-3.5 ${riesgoColor}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-wider opacity-80">Índice de Calor (Rothfusz NOAA)</p>
                  <p className="text-2xl font-extrabold">{clima.sensacion_termica_c.toFixed(1)} °C</p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-black/25">
                  {clima.nivel_riesgo}
                </span>
              </div>
              <p className="text-xs mt-1.5 opacity-90">{clima.efecto_fisiologico}</p>
            </div>
          )}
        </div>

        {/* PANEL 3: Detalle de Factura y Comparativa */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-lg">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Panel 3
            </span>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Receipt className="w-5 h-5 text-emerald-400" />
              Detalle de Factura y Comparativa
            </h2>
          </div>

          {!registroActivo || !proyeccion ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              Selecciona un medidor para visualizar la factura ENDE DELBENI.
            </div>
          ) : (
            <>
              {/* Tarjeta principal de Comparativa */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    Factura Real ({registroActivo.periodo})
                  </p>
                  <p className="text-2xl font-extrabold text-white mt-1">
                    Bs. {registroActivo.total_pagar_bs.toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {registroActivo.consumo_kwh.toFixed(0)} kWh · {registroActivo.origen}
                  </p>
                </div>

                <div
                  className={`rounded-xl p-3.5 border ${
                    proyeccion.mismo_clima_base
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : varPositiva
                      ? 'bg-rose-500/15 border-rose-500/40'
                      : 'bg-sky-500/15 border-sky-500/40'
                  }`}
                >
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-300">
                    {proyeccion.mismo_clima_base ? 'Escenario Base (Sin cambio)' : 'Proyección Climática'}
                  </p>
                  <p className="text-2xl font-extrabold text-white mt-1">
                    Bs. {(proyeccion.mismo_clima_base ? registroActivo.total_pagar_bs : proyeccion.total_pagar_bs).toFixed(2)}
                  </p>
                  <p className="text-xs mt-0.5 text-slate-200">
                    {proyeccion.mismo_clima_base ? (
                      <span>{registroActivo.consumo_kwh.toFixed(0)} kWh (clima real del mes)</span>
                    ) : (
                      <span className={varPositiva ? 'text-rose-300 font-semibold' : 'text-sky-300 font-semibold'}>
                        {proyeccion.consumo_simulado_kwh.toFixed(1)} kWh ({proyeccion.diferencia_kwh >= 0 ? '+' : ''}
                        {proyeccion.diferencia_kwh.toFixed(1)} kWh · {proyeccion.diferencia_bs >= 0 ? '+' : ''}Bs.{' '}
                        {proyeccion.diferencia_bs.toFixed(2)} / {proyeccion.diferencia_porc >= 0 ? '+' : ''}
                        {proyeccion.diferencia_porc}%)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* Desglose estilo factura ENDE DELBENI */}
              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 text-xs">
                <div className="grid grid-cols-3 text-[11px] text-slate-400 border-b border-slate-800 pb-1.5 mb-2 font-semibold">
                  <span>Concepto ENDE</span>
                  <span className="text-right">Real ({registroActivo.periodo})</span>
                  <span className="text-right">Proyección</span>
                </div>
                <div className="space-y-2 text-slate-200">
                  <div className="grid grid-cols-3">
                    <span className="text-slate-300">Consumo (kWh)</span>
                    <span className="text-right font-medium">{registroActivo.consumo_kwh.toFixed(0)} kWh</span>
                    <span className="text-right font-semibold text-cyan-300">
                      {(proyeccion.mismo_clima_base ? registroActivo.consumo_kwh : proyeccion.consumo_simulado_kwh).toFixed(1)} kWh
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-300">Importe Energía</span>
                    <span className="text-right">Bs. {registroActivo.importe_energia_bs.toFixed(2)}</span>
                    <span className="text-right font-medium">
                      Bs. {(proyeccion.mismo_clima_base ? registroActivo.importe_energia_bs : proyeccion.importe_energia_bs).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-300">Alumbrado Público</span>
                    <span className="text-right">Bs. {registroActivo.tasa_alumbrado_bs.toFixed(2)}</span>
                    <span className="text-right font-medium">
                      Bs. {(proyeccion.mismo_clima_base ? registroActivo.tasa_alumbrado_bs : proyeccion.tasa_alumbrado_bs).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3">
                    <span className="text-slate-300">Aseo Urbano</span>
                    <span className="text-right">Bs. {registroActivo.tasa_aseo_bs.toFixed(2)}</span>
                    <span className="text-right font-medium">
                      Bs. {(proyeccion.mismo_clima_base ? registroActivo.tasa_aseo_bs : proyeccion.tasa_aseo_bs).toFixed(2)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 border-t border-slate-800 pt-2 font-bold text-sm text-white">
                    <span>TOTAL A PAGAR</span>
                    <span className="text-right">Bs. {registroActivo.total_pagar_bs.toFixed(2)}</span>
                    <span
                      className={`text-right ${
                        proyeccion.mismo_clima_base
                          ? 'text-emerald-400'
                          : varPositiva
                          ? 'text-rose-400'
                          : varNegativa
                          ? 'text-sky-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      Bs. {(proyeccion.mismo_clima_base ? registroActivo.total_pagar_bs : proyeccion.total_pagar_bs).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Desglose por bloques tarifarios */}
              <div className="overflow-x-auto">
                <p className="text-[11px] font-semibold text-slate-400 uppercase mb-1.5">
                  Bloques tarifarios AETN 666/2023 ({proyeccion.bloque_alcanzado})
                </p>
                <table className="w-full text-[11px] text-left">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-1.5">Bloque</th>
                      <th className="py-1.5 text-right">kWh</th>
                      <th className="py-1.5 text-right">Bs/kWh</th>
                      <th className="py-1.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-200">
                    {proyeccion.desglose_por_bloques.map((b, i) => (
                      <tr key={i}>
                        <td className="py-1.5 pr-2">{b.bloque}</td>
                        <td className="py-1.5 text-right">{b.kwh_en_bloque.toFixed(1)}</td>
                        <td className="py-1.5 text-right">{b.tarifa_bs_kwh.toFixed(3)}</td>
                        <td className="py-1.5 text-right font-medium">Bs. {b.subtotal_bs.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
