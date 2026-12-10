import { useState } from 'react';
import { BarChart3, CheckCircle2, FileCheck2, Info, AlertCircle } from 'lucide-react';
import type { EstadisticaMuestra, ValidacionMapeResponse } from '../types';

interface Props {
  data: ValidacionMapeResponse | null;
  cargando: boolean;
  onRecargar: () => void;
}

function CurvaComparativaSVG({
  puntos,
}: {
  puntos: Array<{ label: string; real: number; sim: number; atipico?: boolean }>;
}) {
  if (puntos.length === 0) return null;
  const w = 640;
  const h = 210;
  const padL = 46;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const maxVal = Math.max(100, ...puntos.flatMap((p) => [p.real, p.sim])) * 1.1;
  const xPos = (i: number) =>
    puntos.length === 1 ? padL + innerW / 2 : padL + (i / (puntos.length - 1)) * innerW;
  const yPos = (v: number) => padT + innerH - (v / maxVal) * innerH;

  const pathReal = puntos.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i)} ${yPos(p.real)}`).join(' ');
  const pathSim = puntos.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i)} ${yPos(p.sim)}`).join(' ');

  return (
    <div className="w-full overflow-x-auto bg-slate-50/70 border border-slate-200 rounded-xl p-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[460px] h-52">
        {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
          const val = Math.round(maxVal * frac);
          const y = yPos(val);
          return (
            <g key={idx}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
              <text x={padL - 6} y={y + 3} fontSize="10" fill="#475569" textAnchor="end">
                {val}
              </text>
            </g>
          );
        })}

        <path d={pathReal} fill="none" stroke="#0284c7" strokeWidth="2.5" />
        <path d={pathSim} fill="none" stroke="#d97706" strokeWidth="2.5" strokeDasharray="5 4" />

        {puntos.map((p, i) => {
          const x = xPos(i);
          return (
            <g key={p.label + i}>
              <circle
                cx={x}
                cy={yPos(p.real)}
                r={p.atipico ? 5 : 4}
                fill={p.atipico ? '#e11d48' : '#0284c7'}
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle
                cx={x}
                cy={yPos(p.sim)}
                r={3.5}
                fill="#d97706"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <text x={x} y={h - 10} fontSize="9.5" fill="#475569" textAnchor="middle">
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 mt-1 px-2">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-sky-600 inline-block" /> Real (kWh)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-amber-600 inline-block border-t border-dashed border-amber-600" /> Simulado (kWh)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Mes atípico desocupado (&lt; 0.25 × P75)
        </span>
      </div>
    </div>
  );
}

const fmtP = (p: number) => (p < 0.0001 ? '< 0.0001' : p.toFixed(4));

function SeccionEstadistica({ e }: { e: EstadisticaMuestra }) {
  const pearsons = [
    { label: 'T media mensual (°C) vs kWh', v: e.pearson_tmedia_kwh },
    { label: 'Índice de calor Rothfusz (°C) vs kWh', v: e.pearson_indice_calor_kwh },
  ];
  const anovas = [
    { label: 'kWh por temporada', v: e.anova_temporada_kwh, dec: 1 },
    { label: 'Consumo normalizado (C / media del hogar)', v: e.anova_temporada_normalizado, dec: 3 },
  ];
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
      <div>
        <h3 className="text-base font-bold text-[#0f2942]">Estadística inferencial de la muestra</h3>
        <p className="text-xs text-slate-600">
          N = {e.n_hogares} hogares válidos · {e.n_registros} registros mensuales · α = 0.05
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <caption className="text-left font-bold text-slate-700 px-3 pt-2">Correlación de Pearson</caption>
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">Variables</th>
                <th className="py-2 px-3 text-right">n</th>
                <th className="py-2 px-3 text-right">r</th>
                <th className="py-2 px-3 text-right">R²</th>
                <th className="py-2 px-3 text-right">p-valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {pearsons.map(({ label, v }) => (
                <tr key={label}>
                  <td className="py-1.5 px-3">{label}</td>
                  <td className="py-1.5 px-3 text-right">{v.n}</td>
                  <td className="py-1.5 px-3 text-right font-semibold">{v.r.toFixed(4)}</td>
                  <td className="py-1.5 px-3 text-right">{v.r2.toFixed(4)}</td>
                  <td className={`py-1.5 px-3 text-right ${v.p_valor < 0.05 ? 'text-emerald-700 font-semibold' : ''}`}>{fmtP(v.p_valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <caption className="text-left font-bold text-slate-700 px-3 pt-2">ANOVA de un factor por temporada climática (media por grupo)</caption>
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">Variable</th>
                {e.anova_temporada_kwh.grupos.map((g) => (
                  <th key={g.temporada} className="py-2 px-3 text-right">{g.temporada} (n={g.n})</th>
                ))}
                <th className="py-2 px-3 text-right">F</th>
                <th className="py-2 px-3 text-right">p-valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {anovas.map(({ label, v, dec }) => (
                <tr key={label}>
                  <td className="py-1.5 px-3">{label}</td>
                  {v.grupos.map((g) => (
                    <td key={g.temporada} className="py-1.5 px-3 text-right">{g.media.toFixed(dec)}</td>
                  ))}
                  <td className="py-1.5 px-3 text-right font-semibold">{v.f_stat.toFixed(2)}</td>
                  <td className={`py-1.5 px-3 text-right ${v.p_valor < 0.05 ? 'text-emerald-700 font-semibold' : ''}`}>{fmtP(v.p_valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs text-left">
          <caption className="text-left font-bold text-slate-700 px-3 pt-2">
            Resumen por bloque tarifario AETN 666/2023 · {e.hogares_con_salto_bloque_3} de {e.n_hogares} hogares superan 200 kWh al menos un mes
          </caption>
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="py-2 px-3">Bloque</th>
              <th className="py-2 px-3 text-right">Registros</th>
              <th className="py-2 px-3 text-right">% registros</th>
              <th className="py-2 px-3 text-right">Hogares que lo alcanzan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {e.resumen_bloques.map((b) => (
              <tr key={b.bloque}>
                <td className="py-1.5 px-3">{b.bloque}</td>
                <td className="py-1.5 px-3 text-right">{b.registros}</td>
                <td className="py-1.5 px-3 text-right">{b.porcentaje_registros.toFixed(1)}%</td>
                <td className="py-1.5 px-3 text-right">{b.hogares}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PanelCientifico({ data, cargando, onRecargar }: Props) {
  const [hogarIdSel, setHogarIdSel] = useState<number>(4);

  if (cargando && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500 shadow-sm">
        Ejecutando auditoría estadística sobre los 54 medidores válidos en SQLite...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500 shadow-sm">
        No se pudieron cargar los resultados de validación.
      </div>
    );
  }

  const n1 = data.validacion_nivel_1_piloto;
  const hogarSel = data.hogares.find((h) => h.hogar_id === hogarIdSel) || data.hogares[0];

  return (
    <div className="space-y-5">
      {/* Encabezado y resumen 3 capas */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#0f2942]">
              VALIDACIÓN EMPÍRICA DEL MODELO
            </span>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2 mt-0.5">
              <BarChart3 className="w-5 h-5 text-[#0f2942]" />
              Módulo Científico y Validación Empírica (N = {data.total_hogares_evaluados} hogares)
            </h2>
          </div>
          <button
            type="button"
            onClick={onRecargar}
            className="text-xs font-semibold px-3.5 py-2 rounded-lg bg-[#0f2942] hover:bg-[#163a5c] text-white cursor-pointer transition"
          >
            Recalcular Auditoría
          </button>
        </div>

        {/* 3 tarjetas principales: Motor Tarifario, Nivel 1, Nivel 2 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* (A) Motor Tarifario */}
          <div className="bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-600 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-700 uppercase">
                (A) Motor Tarifario AETN 666/2023
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">
              {data.mape_motor_tarifario_bs.toFixed(2)}%{' '}
              <span className="text-sm font-semibold text-emerald-700">MAPE Bs.</span>
            </p>
            <p className="text-xs text-slate-700 mt-1.5">
              Estructura tarifaria contrastada con {data.facturas_pdf_motor_tarifario} facturas PDF reales (meta &lt; 5%).
            </p>
          </div>

          {/* (B) Nivel 1 Piloto Medidor 115 */}
          <div className="bg-blue-50 border border-blue-200 border-l-4 border-l-blue-600 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-700 uppercase">
                (B) Nivel 1 · Piloto ({n1.codigo_medidor})
              </span>
              <FileCheck2 className="w-4 h-4 text-blue-600 shrink-0" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">
              {n1.mape_kwh.toFixed(2)}%{' '}
              <span className="text-sm font-semibold text-blue-700">MAPE kWh</span>
            </p>
            <p className="text-xs text-slate-700 mt-1.5">
              MAPE Bs.: <strong>{n1.mape_bs.toFixed(2)}%</strong> · Inventario físico real levantado por placa técnica ({n1.facturas} facturas).
            </p>
          </div>

          {/* (C) Nivel 2 Benchmark 15 Hogares */}
          <div className="bg-amber-50 border border-amber-200 border-l-4 border-l-amber-600 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700 uppercase">
                (C) Nivel 2 · Benchmark sin Encuesta ({data.total_hogares_evaluados} hogares)
              </span>
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <p className="text-3xl font-extrabold text-slate-900 mt-2">
              {data.mape_depurado_kwh.toFixed(2)}%{' '}
              <span className="text-sm font-semibold text-amber-700">MAPE Dep. kWh</span>
            </p>
            <p className="text-xs text-slate-700 mt-1.5">
              Dep. Bs.: <strong>{data.mape_depurado_bs.toFixed(2)}%</strong> · Referencia de estimación por equipos sin levantamiento de campo ({data.total_facturas_depuradas} facturas válidas; bruto: {data.mape_bruto_kwh}% kWh / {data.mape_bruto_bs}% Bs.).
            </p>
          </div>
        </div>

        {/* Interpretación Metodológica de Resultados */}
        <div className="mt-4 bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#0f2942] shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 leading-relaxed">
            <p className="font-bold text-[#0f2942] mb-1">Interpretación Metodológica de Resultados</p>
            <p>{data.conclusion_cientifica}</p>
            <p className="text-slate-500 mt-1.5">
              Criterio uniforme de desocupación:{' '}
              <code className="bg-slate-200/70 px-1.5 py-0.5 rounded text-slate-800">{data.criterio_atipicos}</code>{' '}
              ({data.total_atipicos_identificados} registros atípicos aislados).
            </p>
          </div>
        </div>
      </div>

      <SeccionEstadistica e={data.estadistica_muestra} />

      {/* Sección Nivel 1: Hogar Piloto (Medidor115) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-bold text-[#0f2942] mb-1">
          Validación Física Directa (Nivel 1) — {n1.hogar} ({n1.codigo_medidor})
        </h3>
        <p className="text-xs text-slate-600 mb-4">
          Inventario fijo real (PRIDE 1.005 kW, CHiQ 1.090 kW, MELING 1.160 kW, LG 1.150 kW, refrigeración Inverter, bomba 0.5 HP, 2 duchas y base) evaluado con fechas reales de lectura y rampa gradual 23.0–26.5 °C.
        </p>

        <CurvaComparativaSVG
          puntos={n1.detalle_facturas.map((d) => ({
            label: d.periodo,
            real: d.kwh_real,
            sim: d.kwh_simulado,
          }))}
        />

        <div className="mt-4 flex justify-end sm:hidden">
          <span className="text-[11px] text-slate-400">Desliza horizontalmente →</span>
        </div>
        <div className="mt-1 sm:mt-4 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">Periodo</th>
                <th className="py-2 px-3 text-right">Días</th>
                <th className="py-2 px-3 text-right">Tmed Pond.</th>
                <th className="py-2 px-3 text-right">Real kWh</th>
                <th className="py-2 px-3 text-right">Sim. kWh</th>
                <th className="py-2 px-3 text-right">Err. kWh</th>
                <th className="py-2 px-3 text-right">Real Bs.</th>
                <th className="py-2 px-3 text-right">Sim. Bs.</th>
                <th className="py-2 px-3 text-right">Err. Bs.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {n1.detalle_facturas.map((d) => (
                <tr key={d.periodo} className="hover:bg-slate-50">
                  <td className="py-1.5 px-3 font-medium text-slate-900">{d.periodo}</td>
                  <td className="py-1.5 px-3 text-right">{d.dias_facturados}</td>
                  <td className="py-1.5 px-3 text-right">{d.temp_media_ponderada}°C</td>
                  <td className="py-1.5 px-3 text-right">{d.kwh_real}</td>
                  <td className="py-1.5 px-3 text-right font-semibold text-amber-700">{d.kwh_simulado}</td>
                  <td className={`py-1.5 px-3 text-right font-semibold ${d.error_kwh_porc <= 10 ? 'text-emerald-700' : 'text-slate-700'}`}>
                    {d.error_kwh_porc}%
                  </td>
                  <td className="py-1.5 px-3 text-right">{d.bs_real.toFixed(1)}</td>
                  <td className="py-1.5 px-3 text-right">{d.bs_simulado.toFixed(1)}</td>
                  <td className="py-1.5 px-3 text-right">{d.error_bs_porc}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sección Nivel 2: Selector de Hogar + Curva + Tabla de 15 Hogares */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0f2942]">
              Benchmark Extensivo sin Encuesta (Nivel 2) — Curva por Hogar
            </h3>
            <p className="text-xs text-slate-600">
              Selecciona cualquiera de los {data.total_hogares_evaluados} hogares para inspeccionar su perfil técnico equivalente fijo y su historial mensual.
            </p>
          </div>
          <select
            value={hogarSel.hogar_id}
            onChange={(e) => setHogarIdSel(Number(e.target.value))}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-[#0f2942]"
          >
            {data.hogares.map((h) => (
              <option key={h.hogar_id} value={h.hogar_id}>
                {h.alias} ({h.codigo_medidor}) — Dep: {h.mape_depurado_kwh}% kWh
              </option>
            ))}
          </select>
        </div>

        <CurvaComparativaSVG
          puntos={hogarSel.detalle_facturas.map((d) => ({
            label: d.periodo,
            real: d.kwh_real,
            sim: d.kwh_simulado,
            atipico: d.es_atipico_desocupado,
          }))}
        />

        {/* Tabla resumen por hogar */}
        <div className="flex justify-end sm:hidden">
          <span className="text-[11px] text-slate-400">Desliza horizontalmente →</span>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">Hogar</th>
                <th className="py-2 px-3">Medidor</th>
                <th className="py-2 px-3 text-right">P75 (kWh)</th>
                <th className="py-2 px-3 text-center">Válidas</th>
                <th className="py-2 px-3 text-right">MAPE Bruto kWh</th>
                <th className="py-2 px-3 text-right">MAPE Bruto Bs.</th>
                <th className="py-2 px-3 text-right">MAPE Dep. kWh</th>
                <th className="py-2 px-3 text-right">MAPE Dep. Bs.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {data.hogares.map((h) => (
                <tr
                  key={h.hogar_id}
                  onClick={() => setHogarIdSel(h.hogar_id)}
                  className={`cursor-pointer hover:bg-slate-50 transition ${
                    h.hogar_id === hogarSel.hogar_id ? 'bg-sky-50 font-medium' : ''
                  }`}
                >
                  <td className="py-1.5 px-3 font-medium text-slate-900">{h.alias}</td>
                  <td className="py-1.5 px-3 text-slate-500">{h.codigo_medidor}</td>
                  <td className="py-1.5 px-3 text-right">{h.p75_kwh}</td>
                  <td className="py-1.5 px-3 text-center">
                    {h.facturas_depuradas}/{h.facturas_totales}
                  </td>
                  <td className="py-1.5 px-3 text-right text-slate-500">{h.mape_bruto_kwh}%</td>
                  <td className="py-1.5 px-3 text-right text-slate-500">{h.mape_bruto_bs}%</td>
                  <td className="py-1.5 px-3 text-right font-semibold text-blue-700">{h.mape_depurado_kwh}%</td>
                  <td className="py-1.5 px-3 text-right font-semibold text-amber-700">{h.mape_depurado_bs}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
