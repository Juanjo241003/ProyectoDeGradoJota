import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Receipt, TrendingUp, Zap } from 'lucide-react';
import { AyudaTooltip } from './AyudaTooltip';
import type { SimulacionResponse } from '../types';

interface Props {
  simulacion: SimulacionResponse | null;
  simFrio: SimulacionResponse | null;
  simCalor: SimulacionResponse | null;
}

const BAR_COLORS = ['#0f2942', '#0284c7', '#059669', '#d97706', '#6366f1', '#ec4899'];

function GaugeBloque({ kwh, bloque }: { kwh: number; bloque: string }) {
  const pct = Math.min(1, Math.max(0, kwh / 1200));
  const angle = -90 + pct * 180;

  return (
    <div className="flex flex-col items-center bg-slate-50 border border-slate-200 rounded-xl p-4">
      <svg viewBox="0 0 220 125" className="w-52 h-28">
        <path d="M 20 110 A 90 90 0 0 1 56 38" fill="none" stroke="#10b981" strokeWidth="14" strokeLinecap="round" />
        <path d="M 60 35 A 90 90 0 0 1 110 20" fill="none" stroke="#0284c7" strokeWidth="14" />
        <path d="M 114 20 A 90 90 0 0 1 164 38" fill="none" stroke="#f59e0b" strokeWidth="14" />
        <path d="M 168 41 A 90 90 0 0 1 200 110" fill="none" stroke="#e11d48" strokeWidth="14" strokeLinecap="round" />

        <g transform={`translate(110,110) rotate(${angle})`}>
          <line x1="0" y1="0" x2="0" y2="-74" stroke="#0f2942" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="0" cy="0" r="6" fill="#0284c7" />
        </g>

        <text x="18" y="122" fontSize="9" fill="#64748b">0</text>
        <text x="100" y="12" fontSize="9" fill="#64748b">500</text>
        <text x="188" y="122" fontSize="9" fill="#64748b">1200+</text>
      </svg>
      <p className="text-[11px] text-slate-500 -mt-1">Bloque tarifario alcanzado</p>
      <p className="text-xs font-bold text-[#0f2942] mt-0.5 text-center">{bloque}</p>
    </div>
  );
}

export function PanelEconomico({ simulacion, simFrio, simCalor }: Props) {
  const sinEquipos = !simulacion || simulacion.detalle_equipos.length === 0;

  if (sinEquipos) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Columna Izquierda vacía */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-700">
              Análisis de Consumo
            </span>
            <h3 className="text-lg font-bold text-[#0f2942] flex items-center gap-2">
              <Zap className="w-5 h-5 text-sky-600" />
              Consumo por Electrodoméstico (kWh y %)
            </h3>
          </div>
          <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-10 text-center text-xs text-slate-600">
            Agrega al menos un electrodoméstico arriba para visualizar el consumo por equipo.
          </div>
        </div>

        {/* Columna Derecha en cero */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 shadow-sm">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Facturación Estimada
            </span>
            <h3 className="text-lg font-bold text-[#0f2942] flex items-center gap-2">
              <Receipt className="w-5 h-5 text-emerald-600" />
              Desglose de Factura Eléctrica
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] text-slate-500 uppercase tracking-wider font-bold">
                Total Mensual Estimado
              </p>
              <p className="text-3xl font-extrabold text-[#0f2942] mt-1">Bs. 0.00</p>
              <p className="text-xs text-slate-500 mt-1">0.0 kWh</p>
            </div>
            <GaugeBloque kwh={0} bloque="Sin equipos activos" />
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Energía Neta (bloques AETN 666/2023)</span>
              <span className="font-semibold">Bs. 0.00</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Alumbrado Público (13.82%)</span>
              <span className="font-semibold">Bs. 0.00</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tasa de Aseo Urbano (por tramo)</span>
              <span className="font-semibold">Bs. 0.00</span>
            </div>
            <div className="flex justify-between text-[#0f2942] font-extrabold border-t border-slate-200 pt-2 text-sm">
              <span>TOTAL A PAGAR</span>
              <span>Bs. 0.00</span>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
            Sin equipos cargados para simular. En un medidor domiciliario activo con 0 kWh, el pliego tarifario vigente contempla igualmente el cargo mínimo (primeros 20 kWh), alumbrado público y aseo urbano.
          </p>
        </div>
      </div>
    );
  }

  const f = simulacion.facturacion;
  const maxComp = Math.max(
    simFrio?.facturacion.total_factura_bs || 1,
    simCalor?.facturacion.total_factura_bs || 1,
    f.total_factura_bs
  );

  const totalKwh = Math.max(0.01, simulacion.consumo_total_kwh);
  const equiposChart = [...simulacion.detalle_equipos]
    .sort((a, b) => b.kwh_mes - a.kwh_mes)
    .map((d) => ({
      nombreCorto: d.nombre.length > 26 ? `${d.nombre.slice(0, 24)}…` : d.nombre,
      nombreCompleto: d.nombre,
      kwh_mes: Number(d.kwh_mes.toFixed(1)),
      pct: Number(((d.kwh_mes / totalKwh) * 100).toFixed(1)),
    }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      {/* Columna Izquierda (Fila 3): Gráfico Recharts por electrodoméstico + Mes Frío vs Caluroso */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-5 shadow-sm">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-sky-700">
            Análisis de Consumo
          </span>
          <h3 className="text-lg font-bold text-[#0f2942] flex items-center gap-2">
            <Zap className="w-5 h-5 text-sky-600" />
            Consumo por Electrodoméstico (kWh y %)
          </h3>
          <p className="text-xs text-slate-500">
            Identifica qué equipo tiene mayor impacto en tu factura mensual.
          </p>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={equiposChart}
              layout="vertical"
              margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis
                type="category"
                dataKey="nombreCorto"
                width={150}
                tick={{ fontSize: 11, fill: '#0f172a' }}
              />
              <Tooltip
                formatter={(value, _name, props) => {
                  const p = props?.payload as { pct?: number; nombreCompleto?: string } | undefined;
                  return [`${value} kWh (${p?.pct ?? 0}%)`, p?.nombreCompleto || 'Consumo'];
                }}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#cbd5e1',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="kwh_mes" name="Consumo (kWh)" radius={[0, 4, 4, 0]}>
                {equiposChart.map((_, idx) => (
                  <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Lista compacta con porcentajes exactos */}
        <div className="space-y-1.5 border-t border-slate-200 pt-3">
          {equiposChart.map((item, idx) => (
            <div key={idx} className="flex items-center justify-between text-xs">
              <span className="text-slate-700 truncate pr-2 flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                />
                {item.nombreCompleto}
              </span>
              <span className="font-semibold text-slate-900 shrink-0">
                {item.kwh_mes} kWh <span className="text-slate-500 font-normal">({item.pct}%)</span>
              </span>
            </div>
          ))}
        </div>

        {/* Comparativo mes frío vs mes caluroso */}
        {simFrio && simCalor && (
          <div className="border-t border-slate-200 pt-4">
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-2.5">
              <TrendingUp className="w-4 h-4 text-sky-600" />
              Comparativo Estacional (mismo inventario)
            </p>
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-sky-800 font-medium">Mes Frío / Surazo (Junio 23.4°C)</span>
                  <span className="font-bold text-slate-900">
                    {simFrio.consumo_total_kwh} kWh · Bs. {simFrio.facturacion.total_factura_bs.toFixed(2)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                  <div
                    className="h-full bg-sky-500 rounded-full"
                    style={{ width: `${(simFrio.facturacion.total_factura_bs / maxComp) * 100}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-rose-700 font-medium">Mes Caluroso (Noviembre 30.0°C)</span>
                  <span className="font-bold text-slate-900">
                    {simCalor.consumo_total_kwh} kWh · Bs. {simCalor.facturacion.total_factura_bs.toFixed(2)}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                  <div
                    className="h-full bg-rose-500 rounded-full"
                    style={{ width: `${(simCalor.facturacion.total_factura_bs / maxComp) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Columna Derecha (Fila 3): Desglose de Factura ENDE DELBENI + Gauge claro */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 shadow-sm">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Facturación Estimada
          </span>
          <h3 className="text-lg font-bold text-[#0f2942] flex items-center gap-2">
            <Receipt className="w-5 h-5 text-emerald-600" />
            Desglose de Factura Eléctrica
          </h3>
        </div>

        {/* Total + Medidor visual de bloque */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
            <p className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
              Total Mensual Estimado
            </p>
            <p className="text-3xl font-extrabold text-[#0f2942] mt-1">
              Bs. {f.total_factura_bs.toFixed(2)}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              {f.consumo_kwh.toFixed(1)} kWh · Indexación {f.factor_indexacion_aplicado}
            </p>
          </div>

          <GaugeBloque kwh={f.consumo_kwh} bloque={f.bloque_alcanzado} />
        </div>

        {/* Alerta de salto de bloque */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs ${
            f.advertencia_salto_bloque
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {f.advertencia_salto_bloque ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          )}
          <span>
            {f.advertencia_salto_bloque ||
              'Consumo dentro de rango estable sin alerta inmediata de salto de bloque.'}
          </span>
        </div>

        {/* Desglose exacto en Bs. */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-xs">
          <div className="flex justify-between text-slate-700">
            <span>Energía Neta (bloques AETN 666/2023)</span>
            <span className="font-semibold">Bs. {f.energia_neta_bs.toFixed(2)}</span>
          </div>
          {f.descuento_tarifa_dignidad_bs > 0 && (
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>(-) Descuento Tarifa Dignidad (25%)</span>
              <span className="font-bold">- Bs. {f.descuento_tarifa_dignidad_bs.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-700">
            <span>Alumbrado Público (13.82%)</span>
            <span className="font-semibold">Bs. {f.alumbrado_publico_bs.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>Tasa de Aseo Urbano (por tramo)</span>
            <span className="font-semibold">Bs. {f.aseo_urbano_bs.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[#0f2942] font-extrabold border-t border-slate-200 pt-2 text-sm">
            <span>TOTAL A PAGAR</span>
            <span className="text-emerald-700">Bs. {f.total_factura_bs.toFixed(2)}</span>
          </div>
        </div>

        {/* Tabla limpia de Bloques Tarifarios */}
        <div className="overflow-x-auto">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              Bloques Tarifarios AETN 666/2023
              <AyudaTooltip
                titulo="Bloque Tarifario / Salto de Bloque"
                texto="En el pliego tarifario domiciliario (AETN N° 666/2023) el precio por kWh sube por escalones (20, 100, 200, 500 kWh), por lo que cruzar un límite encarece la factura."
              />
            </p>
            <span className="text-[11px] text-slate-400 sm:hidden">Desliza horizontalmente →</span>
          </div>
          <table className="w-full text-[11px] text-left">
            <thead className="bg-slate-50 text-slate-600 border-y border-slate-200">
              <tr>
                <th className="py-1.5 px-2">Bloque</th>
                <th className="py-1.5 px-2 text-right">kWh</th>
                <th className="py-1.5 px-2 text-right">Bs/kWh</th>
                <th className="py-1.5 px-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {f.desglose_por_bloques.map((b, i) => (
                <tr key={i}>
                  <td className="py-1.5 px-2">{b.bloque}</td>
                  <td className="py-1.5 px-2 text-right">{b.kwh_en_bloque.toFixed(1)}</td>
                  <td className="py-1.5 px-2 text-right">{b.tarifa_bs_kwh.toFixed(3)}</td>
                  <td className="py-1.5 px-2 text-right font-semibold text-slate-900">
                    Bs. {b.subtotal_bs.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
