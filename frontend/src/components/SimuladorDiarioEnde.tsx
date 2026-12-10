import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  CloudSnow,
  Droplets,
  FileEdit,
  Flame,
  Gauge,
  Info,
  Lightbulb,
  MapPin,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Thermometer,
  TrendingUp,
} from 'lucide-react';
import { AyudaTooltip } from './AyudaTooltip';
import { api } from '../api';
import type {
  EndeSimulacionDiariaResponse,
  EscenarioClimatico,
  MedidorEndeFicha,
  RegistroEndeMensual,
} from '../types';

interface Props {
  medidor: MedidorEndeFicha | null;
  registroBase: RegistroEndeMensual | null;
  escenarios: EscenarioClimatico[];
  refreshKey?: number;
}

const MESES_CORTO: Record<number, string> = {
  1: 'Ene', 2: 'Feb', 3: 'Mar', 4: 'Abr',
  5: 'May', 6: 'Jun', 7: 'Jul', 8: 'Ago',
  9: 'Sep', 10: 'Oct', 11: 'Nov', 12: 'Dic',
};

const MESES_LARGO: Array<{ num: number; nombre: string }> = [
  { num: 1, nombre: 'Enero' }, { num: 2, nombre: 'Febrero' }, { num: 3, nombre: 'Marzo' },
  { num: 4, nombre: 'Abril' }, { num: 5, nombre: 'Mayo' }, { num: 6, nombre: 'Junio' },
  { num: 7, nombre: 'Julio' }, { num: 8, nombre: 'Agosto' }, { num: 9, nombre: 'Septiembre' },
  { num: 10, nombre: 'Octubre' }, { num: 11, nombre: 'Noviembre' }, { num: 12, nombre: 'Diciembre' },
];

export function SimuladorDiarioEnde({ medidor, registroBase, escenarios, refreshKey = 0 }: Props) {
  const [modoEntrada, setModoEntrada] = useState<'medidor' | 'manual'>('medidor');

  // Estado para modo manual ("Ingresar mi propia factura")
  const [manualAlias, setManualAlias] = useState<string>('');
  const [manualMes, setManualMes] = useState<number>(10);
  const [manualAnio, setManualAnio] = useState<2025 | 2026>(2026);
  const [manualKwh, setManualKwh] = useState<number>(250);
  const [manualTotalBs, setManualTotalBs] = useState<string>('');
  const [manualDignidad, setManualDignidad] = useState<boolean>(false);
  const [manualTrigger, setManualTrigger] = useState<number>(0);

  const [anioObjetivo, setAnioObjetivo] = useState<2026 | 2027>(2027);
  const [mesClima, setMesClima] = useState<number | null>(registroBase?.mes ?? 9);
  const [temperatura, setTemperatura] = useState<number>(
    Number(((registroBase?.temperatura_historica_c ?? 26.7) + 1.2).toFixed(1))
  );
  const [humedad, setHumedad] = useState<number>(registroBase?.humedad_historica_pct ?? 70.0);
  const [variacionPct, setVariacionPct] = useState<number>(12);
  const [simDiaria, setSimDiaria] = useState<EndeSimulacionDiariaResponse | null>(null);
  const [cargando, setCargando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const aplicarClimaObjetivo = (mesNum: number, anioObj: 2026 | 2027) => {
    const esc = escenarios.find((e) => e.mes_numero === mesNum);
    const base2026Temp = esc ? esc.temp_media : (registroBase?.temperatura_historica_c ?? 27.0);
    const base2026Hum = esc ? esc.humedad_relativa_prom : (registroBase?.humedad_historica_pct ?? 75.0);

    setMesClima(mesNum);
    setAnioObjetivo(anioObj);
    if (anioObj === 2027) {
      setTemperatura(Math.min(43, Number((base2026Temp + 1.2).toFixed(1))));
      setHumedad(base2026Hum);
    } else {
      setTemperatura(base2026Temp);
      setHumedad(base2026Hum);
    }
  };

  const restaurarClimaHistorico = () => {
    if (modoEntrada === 'manual') {
      const esc = escenarios.find((e) => e.mes_numero === manualMes);
      setMesClima(manualMes);
      setAnioObjetivo(manualAnio <= 2026 ? 2026 : 2027);
      if (simDiaria?.temperatura_base_c !== undefined && simDiaria?.humedad_base_pct !== undefined) {
        setTemperatura(simDiaria.temperatura_base_c);
        setHumedad(simDiaria.humedad_base_pct);
      } else if (esc) {
        setTemperatura(esc.temp_media);
        setHumedad(esc.humedad_relativa_prom);
      }
      return;
    }
    if (!registroBase) return;
    setMesClima(registroBase.mes);
    setAnioObjetivo(registroBase.anio <= 2026 ? 2026 : 2027);
    setTemperatura(registroBase.temperatura_historica_c);
    setHumedad(registroBase.humedad_historica_pct);
  };

  const sincronizarMes = (mesNum: number) => {
    aplicarClimaObjetivo(mesNum, anioObjetivo);
  };

  // Sincronizar clima objetivo al cambiar medidor/mes o cambiar entre modo medidor y manual
  useEffect(() => {
    if (modoEntrada === 'manual') {
      if (escenarios.length > 0) {
        aplicarClimaObjetivo(manualMes, anioObjetivo);
      }
    } else if (registroBase && escenarios.length > 0) {
      aplicarClimaObjetivo(registroBase.mes, 2027);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modoEntrada, registroBase?.periodo, medidor?.codigo_consumidor, escenarios.length]);

  useEffect(() => {
    if (modoEntrada === 'medidor' && (!medidor || !registroBase)) return;
    if (modoEntrada === 'manual' && (!Number.isFinite(manualKwh) || manualKwh < 1)) return;

    const timer = setTimeout(() => {
      setCargando(true);
      const totalManualNum = Number(manualTotalBs);
      const payload =
        modoEntrada === 'manual'
          ? {
              codigo_consumidor: 'MANUAL',
              periodo_base: `${String(manualMes).padStart(2, '0')}/${manualAnio}`,
              consumo_base_kwh: Math.min(5000, Math.max(1, manualKwh)),
              mes_base: manualMes,
              anio_base: manualAnio,
              mes_objetivo: mesClima,
              anio_objetivo: anioObjetivo,
              temperatura_c: temperatura,
              humedad_pct: humedad,
              variacion_pct: variacionPct,
              modo_manual: true,
              tarifa_dignidad: manualDignidad,
              total_base_manual_bs:
                manualTotalBs.trim() !== '' && Number.isFinite(totalManualNum) && totalManualNum > 0
                  ? totalManualNum
                  : null,
            }
          : {
              codigo_consumidor: medidor!.codigo_consumidor,
              periodo_base: registroBase!.periodo,
              consumo_base_kwh: registroBase!.consumo_kwh,
              mes_base: registroBase!.mes,
              anio_base: registroBase!.anio,
              temperatura_base_c: registroBase!.temperatura_historica_c,
              humedad_base_pct: registroBase!.humedad_historica_pct,
              mes_objetivo: mesClima,
              anio_objetivo: anioObjetivo,
              temperatura_c: temperatura,
              humedad_pct: humedad,
              variacion_pct: variacionPct,
              total_base_bs: registroBase!.total_pagar_bs,
              importe_energia_base_bs: registroBase!.importe_energia_bs,
              tasa_alumbrado_base_bs: registroBase!.tasa_alumbrado_bs,
              tasa_aseo_base_bs: registroBase!.tasa_aseo_bs,
            };

      api
        .simularDiarioEnde(payload)
        .then((res) => {
          setSimDiaria(res);
          setErrorMsg(null);
        })
        .catch((err) => setErrorMsg(`Error en simulación diaria: ${String(err)}`))
        .finally(() => setCargando(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [
    modoEntrada,
    medidor,
    registroBase,
    manualMes,
    manualAnio,
    manualKwh,
    manualTotalBs,
    manualDignidad,
    manualTrigger,
    mesClima,
    anioObjetivo,
    temperatura,
    humedad,
    variacionPct,
    refreshKey,
  ]);

  // Construcción unificada del registro base efectivo (Medidor ENDE o Factura Manual)
  const periodoManualStr = `${String(manualMes).padStart(2, '0')}/${manualAnio}`;
  const registroEfectivo: RegistroEndeMensual | null =
    modoEntrada === 'manual'
      ? {
          periodo: periodoManualStr,
          mes: manualMes,
          anio: manualAnio,
          consumo_kwh: Math.min(5000, Math.max(1, manualKwh || 1)),
          importe_energia_bs: simDiaria?.base_energia_bs ?? 0,
          tasa_alumbrado_bs: simDiaria?.base_alumbrado_bs ?? 0,
          tasa_aseo_bs: simDiaria?.base_aseo_bs ?? 0,
          total_pagar_bs: simDiaria?.base_total_bs ?? 0,
          origen: 'Factura Manual',
          temperatura_historica_c: simDiaria?.temperatura_base_c ?? 27.0,
          humedad_historica_pct: simDiaria?.humedad_base_pct ?? 75.0,
          sensacion_termica_historica_c: simDiaria?.sensacion_termica_base_c ?? 30.0,
        }
      : registroBase;

  const tituloEncabezado =
    modoEntrada === 'manual'
      ? `${manualAlias.trim() || 'Mi Hogar'} · Factura Manual (${periodoManualStr})`
      : medidor && registroBase
      ? `Medidor ${medidor.numero_medidor} (Cód. ${medidor.codigo_consumidor}) · Periodo Base ${registroBase.periodo}`
      : 'Sin medidor seleccionado';

  const subtituloEncabezado =
    modoEntrada === 'manual'
      ? 'Trinidad, Beni · Tarifa Domiciliaria AETN 666/2023 (Cálculo en memoria, sin modificar BD)'
      : medidor
      ? `${medidor.zona_direccion} · ${medidor.ciudad} (${medidor.categoria})`
      : '';

  const clima = simDiaria?.clima_evaluado;
  const riesgoColor =
    clima?.nivel_riesgo === 'Peligro Extremo' || clima?.nivel_riesgo === 'Peligro'
      ? 'bg-rose-50 border-rose-200 text-rose-800'
      : clima?.nivel_riesgo === 'Precaución Extrema'
      ? 'bg-amber-50 border-amber-200 text-amber-800'
      : clima?.nivel_riesgo === 'Precaución'
      ? 'bg-yellow-50 border-yellow-200 text-yellow-800'
      : 'bg-emerald-50 border-emerald-200 text-emerald-800';

  const varPos = (simDiaria?.diferencia_bs ?? 0) > 0.01;
  const varNeg = (simDiaria?.diferencia_bs ?? 0) < -0.01;

  return (
    <div className="space-y-5">
      {/* Selector segmentado: Medidor ENDE vs Ingresar mi propia factura */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setModoEntrada('medidor')}
          className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
            modoEntrada === 'medidor'
              ? 'bg-[#0f2942] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Gauge className="w-4 h-4 shrink-0" />
          <span>Casos de Estudio (hogares reales)</span>
        </button>
        <button
          type="button"
          onClick={() => setModoEntrada('manual')}
          className={`px-4 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
            modoEntrada === 'manual'
              ? 'bg-[#0f2942] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileEdit className="w-4 h-4 shrink-0" />
          <span>Ingresar mi propia factura</span>
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
              modoEntrada === 'manual'
                ? 'bg-sky-400/25 text-sky-100 border border-sky-300/30'
                : 'bg-sky-50 text-sky-700 border border-sky-200'
            }`}
          >
            Usuario nuevo
          </span>
        </button>
      </div>

      {/* Formulario de entrada manual cuando está activo "Ingresar mi propia factura" */}
      {modoEntrada === 'manual' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0f2942] flex items-center gap-2">
                <FileEdit className="w-4 h-4 text-sky-600" />
                Proyecta tu propia factura eléctrica
              </h3>
              <p className="text-xs text-slate-500">
                Ingresa los datos de tu aviso de cobranza sin registro ni cambios en la base de datos.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <label className="flex flex-col gap-1 text-slate-700 font-semibold">
              Nombre / Alias del hogar (opcional)
              <input
                type="text"
                value={manualAlias}
                onChange={(e) => setManualAlias(e.target.value)}
                placeholder="Ej. Mi Casa"
                className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-normal focus:outline-none focus:border-[#0f2942]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-slate-700 font-semibold">
                Mes factura
                <select
                  value={manualMes}
                  onChange={(e) => {
                    const m = Number(e.target.value);
                    setManualMes(m);
                    aplicarClimaObjetivo(m, anioObjetivo);
                  }}
                  className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-medium focus:outline-none focus:border-[#0f2942]"
                >
                  {MESES_LARGO.map((m) => (
                    <option key={m.num} value={m.num}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-slate-700 font-semibold">
                Año
                <select
                  value={manualAnio}
                  onChange={(e) => setManualAnio(Number(e.target.value) as 2025 | 2026)}
                  className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-medium focus:outline-none focus:border-[#0f2942]"
                >
                  <option value={2025}>2025</option>
                  <option value={2026}>2026</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1 text-slate-700 font-semibold">
              Consumo de tu factura (kWh)
              <input
                type="number"
                min={1}
                max={5000}
                step={1}
                value={manualKwh}
                onChange={(e) => setManualKwh(Math.min(5000, Math.max(1, Number(e.target.value) || 1)))}
                className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold focus:outline-none focus:border-[#0f2942]"
              />
              <span className="text-[11px] font-normal text-slate-500">
                Aparece como &lsquo;Consumo kWh&rsquo; en tu factura o aviso de cobranza de luz.
              </span>
            </label>

            <label className="flex flex-col gap-1 text-slate-700 font-semibold">
              Total pagado en Bs. (opcional)
              <input
                type="number"
                min={0}
                step={0.1}
                value={manualTotalBs}
                onChange={(e) => setManualTotalBs(e.target.value)}
                placeholder="Automático AETN 666/2023"
                className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-normal focus:outline-none focus:border-[#0f2942]"
              />
              <span className="text-[11px] font-normal text-slate-500">
                Opcional: si lo dejas vacío, calculamos tu factura base oficial con la tarifa AETN 666/2023.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={manualDignidad}
                onClick={() => setManualDignidad((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  manualDignidad ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                    manualDignidad ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
              <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className={`w-4 h-4 ${manualDignidad ? 'text-emerald-600' : 'text-slate-400'}`} />
                Tarifa Dignidad (25% desc. si ≤ 70 kWh/mes)
              </span>
            </div>

            <button
              type="button"
              onClick={() => setManualTrigger((n) => n + 1)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0f2942] hover:bg-[#163a5c] text-white cursor-pointer transition shadow-sm"
            >
              Simular mi factura
            </button>
          </div>
        </div>
      )}

      {!registroEfectivo ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Selecciona un medidor y mes en el Panel de Consumo o cambia a &ldquo;Ingresar mi propia factura&rdquo; para simular.
        </div>
      ) : (
        <>
          {/* Ficha resumida del medidor / factura manual */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {modoEntrada === 'manual' ? 'Factura Ingresada (Modo Usuario)' : 'Medidor Activo (Sincronizado desde Dashboard)'}
              </p>
              <p className="text-base font-bold text-[#0f2942]">{tituloEncabezado}</p>
              <p className="text-xs text-slate-600 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {subtituloEncabezado}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Sensación Térmica Histórica ({registroEfectivo.periodo})</p>
              <p className="text-xl font-extrabold text-amber-700">
                {registroEfectivo.sensacion_termica_historica_c.toFixed(1)} °C{' '}
                <span className="text-xs font-normal text-slate-500">
                  (Temp. {registroEfectivo.temperatura_historica_c.toFixed(1)}°C)
                </span>
              </p>
            </div>
          </div>

      {/* Bloque comparativo explícito: Histórico (Mes/Año) vs Proyección (Mes/Año) */}
      {simDiaria && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-3 items-center">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Histórico ({MESES_CORTO[registroEfectivo.mes]}/{registroEfectivo.anio})
              </p>
              <p className="text-xs text-slate-600">
                Temp. media: <strong>{registroEfectivo.temperatura_historica_c.toFixed(1)} °C</strong> · Humedad:{' '}
                <strong>{registroEfectivo.humedad_historica_pct.toFixed(0)}%</strong> · HI:{' '}
                <strong className="text-amber-700">{simDiaria.sensacion_termica_base_c.toFixed(1)} °C</strong>
              </p>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="text-lg font-extrabold text-slate-900">
                  {registroEfectivo.consumo_kwh.toFixed(0)} kWh
                </span>
                <span className="text-lg font-extrabold text-emerald-700">
                  Bs. {registroEfectivo.total_pagar_bs.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center py-1 lg:px-2">
              <ArrowDown className="w-5 h-5 text-slate-400 lg:hidden" />
              <ArrowRight className="w-5 h-5 text-slate-400 hidden lg:block" />
            </div>

            <div
              className={`rounded-xl p-3.5 border space-y-1.5 ${
                simDiaria.mismo_clima_base
                  ? 'bg-emerald-50 border-emerald-200'
                  : varPos
                  ? 'bg-rose-50 border-rose-200'
                  : 'bg-sky-50 border-sky-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase text-slate-600">
                  Proyección ({MESES_CORTO[mesClima ?? registroEfectivo.mes]}/{anioObjetivo})
                </p>
                {!simDiaria.mismo_clima_base && (
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      varPos ? 'bg-rose-600 text-white' : 'bg-sky-700 text-white'
                    }`}
                  >
                    {simDiaria.delta_sensacion_termica_c >= 0 ? '+' : ''}
                    {simDiaria.delta_sensacion_termica_c.toFixed(1)} °C ·{' '}
                    {simDiaria.delta_kwh >= 0 ? '+' : ''}
                    {simDiaria.delta_kwh.toFixed(1)} kWh ·{' '}
                    {simDiaria.delta_bs >= 0 ? '+' : ''}Bs. {simDiaria.delta_bs.toFixed(2)}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700">
                Temp. media: <strong>{temperatura.toFixed(1)} °C</strong> · Humedad:{' '}
                <strong>{humedad.toFixed(0)}%</strong> · HI:{' '}
                <strong className="text-amber-800">{simDiaria.sensacion_termica_proyectada_c.toFixed(1)} °C</strong>
              </p>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="text-lg font-extrabold text-slate-900">
                  {simDiaria.consumo_proyectado_mensual_kwh.toFixed(1)} kWh
                </span>
                <span className="text-lg font-extrabold text-[#0f2942]">
                  Bs. {(simDiaria.mismo_clima_base ? registroEfectivo.total_pagar_bs : simDiaria.total_pagar_bs).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {simDiaria.mismo_clima_base ? (
            <div className="bg-sky-50 border border-sky-200 text-sky-900 rounded-lg px-3 py-2 text-xs flex items-center gap-2">
              <Info className="w-4 h-4 text-sky-600 shrink-0" />
              <span>
                Estás viendo el escenario base (mismo clima histórico); selecciona otro mes,{' '}
                <strong>&ldquo;Proyección Año Siguiente (+1.5 °C)&rdquo;</strong> o sube la temperatura para ver el aumento en la factura.
              </span>
            </div>
          ) : anioObjetivo === 2027 ? (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3 py-2 text-xs flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Escenario cálido 2027: clima base histórico 2026 + anomalía térmica (+1.2 °C, ref. variabilidad cálida / IPCC; ajustable). Variación en Sensación Térmica Rothfusz:{' '}
                <strong>
                  {simDiaria.delta_sensacion_termica_c >= 0 ? '+' : ''}
                  {simDiaria.delta_sensacion_termica_c.toFixed(1)} °C
                </strong>
                . {simDiaria.explicacion_termica.includes('Salto de bloque') ? simDiaria.explicacion_termica.split('Salto de bloque')[1].replace(/^/, 'Salto de bloque') : ''}
              </span>
            </div>
          ) : (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              {simDiaria.explicacion_termica}
            </p>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-2.5 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Controles climáticos + Tarjetas comparativas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Controles climáticos sincronizados */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Thermometer className="w-4 h-4 text-amber-600" />
              Escenario Climático (Trinidad)
            </h3>
            <div className="flex items-center gap-2">
              <label htmlFor="anio-proyectar" className="text-xs font-semibold text-slate-600">
                Año a proyectar:
              </label>
              <select
                id="anio-proyectar"
                value={anioObjetivo}
                onChange={(e) => {
                  const nextAnio = Number(e.target.value) as 2026 | 2027;
                  aplicarClimaObjetivo(mesClima ?? registroEfectivo.mes, nextAnio);
                }}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-[#0f2942] focus:outline-none focus:border-[#0f2942]"
              >
                <option value={2026}>2026</option>
                <option value={2027}>2027</option>
              </select>
              {cargando && <span className="text-xs text-sky-600 font-medium animate-pulse">Calculando 30 días...</span>}
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-1.5">
            {escenarios.map((esc) => {
              const active = mesClima === esc.mes_numero;
              const tempBtn =
                anioObjetivo === 2027
                  ? Math.min(43, Number((esc.temp_media + 1.2).toFixed(1)))
                  : esc.temp_media;
              return (
                <button
                  key={esc.id}
                  type="button"
                  onClick={() => sincronizarMes(esc.mes_numero)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-[#0f2942] border-[#0f2942] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <div>{esc.mes_nombre.slice(0, 3)}</div>
                  <div className={`text-[10px] ${active ? 'text-sky-200' : 'text-slate-500'}`}>
                    {tempBtn.toFixed(1)}°C
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMesClima(null);
                setTemperatura(Math.min(43, Number((registroEfectivo.temperatura_historica_c + 1.5).toFixed(1))));
                setHumedad(Math.min(95, Math.round(registroEfectivo.humedad_historica_pct + 1)));
              }}
              className="text-xs px-2.5 py-1 rounded-lg bg-[#0f2942] text-white hover:bg-[#163a5c] font-semibold flex items-center gap-1 cursor-pointer shadow-sm"
            >
              <TrendingUp className="w-3.5 h-3.5 text-amber-300" /> Proyección Año Siguiente (+1.5 °C)
            </button>
            <button
              type="button"
              onClick={() => {
                setMesClima(null);
                setTemperatura(23.4);
                setHumedad(75);
              }}
              className="text-xs px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 flex items-center gap-1 cursor-pointer"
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
              className="text-xs px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 hover:bg-orange-100 flex items-center gap-1 cursor-pointer"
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
              className="text-xs px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" /> Ola Extrema 41.3°C
            </button>
            {simDiaria && !simDiaria.mismo_clima_base && (
              <button
                type="button"
                onClick={restaurarClimaHistorico}
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Restaurar mes real
              </button>
            )}
          </div>

          <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 flex items-center gap-1.5">
                  <Thermometer className="w-3.5 h-3.5 text-amber-600" /> Temperatura ambiente
                </span>
                <span className="font-bold text-slate-900">{temperatura.toFixed(1)} °C</span>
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
                className="w-full h-3 py-1 accent-[#0f2942] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700 flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-sky-600" /> Humedad relativa
                </span>
                <span className="font-bold text-slate-900">{humedad.toFixed(0)} %</span>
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
                className="w-full h-3 py-1 accent-sky-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-700">Variabilidad diaria controlada</span>
                <span className="font-bold text-slate-900">±{variacionPct} %</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={variacionPct}
                onChange={(e) => setVariacionPct(Number(e.target.value))}
                className="w-full h-3 py-1 accent-slate-700 cursor-pointer"
              />
            </div>
          </div>

          {clima && (
            <div className={`rounded-xl border p-3 ${riesgoColor}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold flex items-center gap-1">
                    Índice de Calor (Rothfusz NOAA)
                    <AyudaTooltip
                      titulo="Sensación Térmica (Rothfusz)"
                      texto="Combina temperatura y humedad para reflejar el calor real que siente el cuerpo y exige más al aire acondicionado."
                    />
                  </p>
                  <p className="text-xl font-extrabold">{clima.sensacion_termica_c.toFixed(1)} °C</p>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/70">
                  {clima.nivel_riesgo}
                </span>
              </div>
              <p className="text-xs mt-1">{clima.efecto_fisiologico}</p>
            </div>
          )}
        </div>

        {/* Tarjetas comparativas: Real vs Proyección 30 días */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-600" />
              Factura Real vs. Proyección (30 Días)
            </h3>
            {simDiaria && (
              <span className="text-xs font-semibold text-slate-500">
                Prom. {simDiaria.promedio_diario_kwh.toFixed(2)} kWh/día
              </span>
            )}
          </div>

          {simDiaria && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                  <p className="text-[11px] uppercase font-semibold text-slate-500">
                    Factura Real ({registroEfectivo.periodo})
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    Bs. {registroEfectivo.total_pagar_bs.toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">{registroEfectivo.consumo_kwh.toFixed(0)} kWh</p>
                </div>

                <div
                  className={`rounded-xl p-3.5 border ${
                    simDiaria.mismo_clima_base
                      ? 'bg-emerald-50 border-emerald-200'
                      : varPos
                      ? 'bg-rose-50 border-rose-200'
                      : 'bg-sky-50 border-sky-200'
                  }`}
                >
                  <p className="text-[11px] uppercase font-semibold text-slate-600">
                    Proyección Simulada (30 días)
                  </p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">
                    Bs. {(simDiaria.mismo_clima_base ? registroEfectivo.total_pagar_bs : simDiaria.total_pagar_bs).toFixed(2)}
                  </p>
                  <p className="text-xs mt-0.5 font-semibold">
                    {simDiaria.mismo_clima_base ? (
                      <span className="text-emerald-700">
                        {simDiaria.consumo_proyectado_mensual_kwh.toFixed(1)} kWh (clima real del mes)
                      </span>
                    ) : (
                      <span className={varPos ? 'text-rose-700' : 'text-sky-700'}>
                        {simDiaria.consumo_proyectado_mensual_kwh.toFixed(1)} kWh ({simDiaria.diferencia_bs >= 0 ? '+' : ''}
                        Bs. {simDiaria.diferencia_bs.toFixed(2)} / {simDiaria.diferencia_porc >= 0 ? '+' : ''}
                        {simDiaria.diferencia_porc}%)
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-2">
                <div className="grid grid-cols-3 font-semibold text-slate-500 border-b border-slate-200 pb-1.5">
                  <span>Concepto</span>
                  <span className="text-right">Real</span>
                  <span className="text-right">Proyección 30d</span>
                </div>
                <div className="grid grid-cols-3 text-slate-700">
                  <span>Importe Energía</span>
                  <span className="text-right">Bs. {registroEfectivo.importe_energia_bs.toFixed(2)}</span>
                  <span className="text-right font-semibold">
                    Bs. {(simDiaria.mismo_clima_base ? registroEfectivo.importe_energia_bs : simDiaria.importe_energia_bs).toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-3 text-slate-700">
                  <span>Alumbrado Público</span>
                  <span className="text-right">Bs. {registroEfectivo.tasa_alumbrado_bs.toFixed(2)}</span>
                  <span className="text-right font-semibold">
                    Bs. {(simDiaria.mismo_clima_base ? registroEfectivo.tasa_alumbrado_bs : simDiaria.tasa_alumbrado_bs).toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-3 text-slate-700">
                  <span>Aseo Urbano</span>
                  <span className="text-right">Bs. {registroEfectivo.tasa_aseo_bs.toFixed(2)}</span>
                  <span className="text-right font-semibold">
                    Bs. {(simDiaria.mismo_clima_base ? registroEfectivo.tasa_aseo_bs : simDiaria.tasa_aseo_bs).toFixed(2)}
                  </span>
                </div>
                <div className="grid grid-cols-3 border-t border-slate-200 pt-2 font-bold text-sm text-slate-900">
                  <span>TOTAL</span>
                  <span className="text-right">Bs. {registroEfectivo.total_pagar_bs.toFixed(2)}</span>
                  <span className={`text-right ${varPos ? 'text-rose-700' : varNeg ? 'text-sky-700' : 'text-emerald-700'}`}>
                    Bs. {(simDiaria.mismo_clima_base ? registroEfectivo.total_pagar_bs : simDiaria.total_pagar_bs).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Consejo automático de ahorro */}
              {(() => {
                const proyKwh = simDiaria.consumo_proyectado_mensual_kwh;
                const baseKwh = registroEfectivo.consumo_kwh;
                const totalProyBs = simDiaria.mismo_clima_base ? registroEfectivo.total_pagar_bs : simDiaria.total_pagar_bs;
                const escalones = [100, 200, 500];
                const escalonSuperado = escalones.find((lim) => baseKwh <= lim && proyKwh > lim);
                const escalonCercano = escalones.find((lim) => proyKwh > lim && proyKwh - lim <= 25);
                const escalonProximo = escalones.find((lim) => proyKwh <= lim && lim - proyKwh <= 25);
                const umbralAlerta = escalonSuperado ?? escalonCercano;
                const ahorroTipBs = (totalProyBs * 0.12).toFixed(2);

                return (
                  <div
                    className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                      umbralAlerta || varPos
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    <Lightbulb
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        umbralAlerta || varPos ? 'text-amber-600' : 'text-emerald-600'
                      }`}
                    />
                    <div className="space-y-1">
                      <p className="font-bold">Consejo automático de ahorro</p>
                      {umbralAlerta ? (
                        <p>
                          Superaste el límite de <strong>{umbralAlerta} kWh</strong>. Reduce{' '}
                          <strong>{(proyKwh - umbralAlerta).toFixed(1)} kWh</strong> este mes para mantenerte en el
                          bloque tarifario más económico.
                        </p>
                      ) : escalonProximo ? (
                        <p>
                          Estás a solo <strong>{(escalonProximo - proyKwh).toFixed(1)} kWh</strong> de saltar al
                          siguiente bloque ({escalonProximo} kWh). Modera el uso en horas pico para evitar el recargo.
                        </p>
                      ) : null}
                      {varPos ? (
                        <p>
                          En Trinidad, fija el aire acondicionado en <strong>24 °C</strong>, limpia los filtros y apoya
                          con ventilador de techo/pie para reducir ~10–15% el consumo de enfriamiento (ahorro estimado:{' '}
                          <strong>~Bs. {ahorroTipBs}/mes</strong>).
                        </p>
                      ) : (
                        !umbralAlerta &&
                        !escalonProximo && (
                          <p>
                            Tu consumo proyectado se mantiene controlado. Mantén el A/C en 24 °C y aprovecha la
                            ventilación natural en horas frescas para conservar una factura estable.
                          </p>
                        )
                      )}
                    </div>
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>

      {/* Gráfico diario Día 1 al 30 + Tabla 30 días */}
      {simDiaria && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="mb-3">
              <h3 className="text-sm font-bold text-slate-900">Consumo Diario Proyectado (Día 1 al Día 30)</h3>
              <p className="text-xs text-slate-500">
                Proyección diaria simulada a partir del historial mensual domiciliario (suma exacta:{' '}
                <strong>{simDiaria.consumo_proyectado_mensual_kwh.toFixed(1)} kWh</strong>).
              </p>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={simDiaria.dias} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="dia" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="consumo_kwh" name="Consumo diario (kWh)" fill="#0f2942" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Detalle Día a Día (30 Días)</h3>
                <p className="text-xs text-slate-500">
                  Proyección diaria simulada a partir del historial mensual domiciliario.
                </p>
              </div>
              <span className="text-[11px] text-slate-400 sm:hidden shrink-0">Desliza horizontalmente →</span>
            </div>
            <div className="max-h-72 overflow-y-auto overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Día</th>
                    <th className="py-2 px-3 text-right">Temp. °C</th>
                    <th className="py-2 px-3 text-right">Consumo kWh</th>
                    <th className="py-2 px-3 text-right">Acumulado kWh</th>
                    <th className="py-2 px-3 text-right">Energía Acum. Bs.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {simDiaria.dias.map((d) => (
                    <tr key={d.dia} className="hover:bg-slate-50">
                      <td className="py-1.5 px-3 font-medium">Día {d.dia}</td>
                      <td className="py-1.5 px-3 text-right">{d.temperatura_c.toFixed(1)} °C</td>
                      <td className="py-1.5 px-3 text-right font-semibold text-[#0f2942]">
                        {d.consumo_kwh.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-3 text-right">{d.acumulado_kwh.toFixed(2)}</td>
                      <td className="py-1.5 px-3 text-right font-medium text-emerald-700">
                        Bs. {d.costo_acumulado_bs.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Corresponde exclusivamente al Importe Energía (Pliego AETN N.º 666/2023). Las tasas de Alumbrado Público y Aseo Urbano se consolidan al cierre mensual en el resumen superior.
            </p>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
