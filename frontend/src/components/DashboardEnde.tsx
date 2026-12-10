import { useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Gauge, MapPin, Receipt, Search, Thermometer, TrendingUp } from 'lucide-react';
import { AyudaTooltip } from './AyudaTooltip';
import { MapaDistritosTrinidad } from './MapaDistritosTrinidad';
import type {
  EscenarioClimatico,
  MedidorEndeHistoricoResponse,
  MedidorEndeResumen,
  RegistroEndeMensual,
} from '../types';

interface Props {
  medidores: MedidorEndeResumen[];
  codigoSel: string;
  onSelectCodigo: (cod: string) => void;
  historico: MedidorEndeHistoricoResponse | null;
  periodoSel: string;
  onSelectPeriodo: (periodo: string) => void;
  escenarios: EscenarioClimatico[];
  cargando: boolean;
}

const MESES_CORTO: Record<number, string> = {
  1: 'Ene', 2: 'Feb', 3: 'Mar', 4: 'Abr',
  5: 'May', 6: 'Jun', 7: 'Jul', 8: 'Ago',
  9: 'Sep', 10: 'Oct', 11: 'Nov', 12: 'Dic',
};

export function DashboardEnde({
  medidores,
  codigoSel,
  onSelectCodigo,
  historico,
  periodoSel,
  onSelectPeriodo,
  escenarios,
  cargando,
}: Props) {
  const [busqueda, setBusqueda] = useState('');
  const [distritoSel, setDistritoSel] = useState<string | null>(null);

  const termino = busqueda.trim().toLowerCase();
  const medidoresDistrito = distritoSel ? medidores.filter((m) => m.distrito === distritoSel) : medidores;
  const medidoresFiltrados = termino
    ? medidoresDistrito.filter(
        (m) =>
          m.codigo_consumidor.toLowerCase().includes(termino) ||
          m.numero_medidor.toLowerCase().includes(termino) ||
          m.zona_direccion.toLowerCase().includes(termino)
      )
    : medidoresDistrito;

  const medidorResumen = medidores.find((m) => m.codigo_consumidor === codigoSel);
  const registros = historico?.registros || [];
  const registroActivo: RegistroEndeMensual | null =
    registros.find((r) => r.periodo === periodoSel) || registros[0] || null;

  const climaMes = registroActivo
    ? escenarios.find((e) => e.mes_numero === registroActivo.mes)
    : undefined;

  const chartData = registros.map((r) => ({
    ...r,
    label: `${MESES_CORTO[r.mes] || r.mes} ${String(r.anio).slice(-2)}`,
  }));

  return (
    <div className="space-y-5">
      <MapaDistritosTrinidad
        distritoSel={distritoSel}
        onSelectDistrito={(d) => {
          setDistritoSel(d);
          const primero = d ? medidores.find((m) => m.distrito === d) : undefined;
          if (primero) onSelectCodigo(primero.codigo_consumidor);
        }}
        medidoresSinDistrito={medidores.filter((m) => !m.distrito).length}
      />

      {/* Barra superior de selección */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-4">
            <label htmlFor="dash-buscar-medidor" className="block text-xs font-semibold text-slate-600 mb-1">
              Buscar medidor ({medidoresFiltrados.length} de {medidores.length} medidores)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="dash-buscar-medidor"
                type="text"
                value={busqueda}
                onChange={(e) => {
                  const val = e.target.value;
                  setBusqueda(val);
                  const t = val.trim().toLowerCase();
                  if (t) {
                    const match = medidoresDistrito.find(
                      (m) =>
                        m.codigo_consumidor.toLowerCase().includes(t) ||
                        m.numero_medidor.toLowerCase().includes(t) ||
                        m.zona_direccion.toLowerCase().includes(t)
                    );
                    if (match && match.codigo_consumidor !== codigoSel) {
                      onSelectCodigo(match.codigo_consumidor);
                    }
                  }
                }}
                placeholder="Código, N° medidor o zona..."
                className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-8 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0f2942]"
              />
            </div>
          </div>

          <div className="lg:col-span-5">
            <label htmlFor="dash-medidor" className="block text-xs font-semibold text-slate-600 mb-1">
              Medidor Domiciliario ({medidoresFiltrados.length} medidores)
            </label>
            <select
              id="dash-medidor"
              value={codigoSel}
              onChange={(e) => onSelectCodigo(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 font-medium focus:outline-none focus:border-[#0f2942]"
            >
              {medidoresFiltrados.length === 0 ? (
                <option value={codigoSel}>Sin coincidencias para &ldquo;{busqueda}&rdquo;</option>
              ) : (
                medidoresFiltrados.map((m) => (
                  <option key={m.codigo_consumidor} value={m.codigo_consumidor}>
                    Medidor {m.numero_medidor} (Cód. {m.codigo_consumidor}) — {m.zona_direccion}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="dash-mes" className="block text-xs font-semibold text-slate-600 mb-1">
              Mes del Historial ({registros.length} periodos)
            </label>
            <select
              id="dash-mes"
              value={registroActivo?.periodo || ''}
              onChange={(e) => onSelectPeriodo(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 font-medium focus:outline-none focus:border-[#0f2942]"
            >
              {registros.map((r) => (
                <option key={r.periodo} value={r.periodo}>
                  {MESES_CORTO[r.mes] || r.mes}/{r.anio} ({r.periodo}) — {r.consumo_kwh.toFixed(0)} kWh
                </option>
              ))}
            </select>
          </div>
        </div>

        {historico && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <span>
              <strong className="text-slate-800">N° de Medidor:</strong> {historico.medidor.numero_medidor} (Cód.{' '}
              {historico.medidor.codigo_consumidor})
            </span>
            <span>
              <strong className="text-slate-800">Ciudad:</strong> {historico.medidor.ciudad}
            </span>
            <span>
              <strong className="text-slate-800">Categoría:</strong> {historico.medidor.categoria}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#0f2942]" />
              <strong className="text-slate-800">Zona:</strong> {historico.medidor.zona_direccion}
            </span>
          </div>
        )}
      </div>

      {cargando && !registroActivo ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Cargando datos del medidor...
        </div>
      ) : (
        <>
          {/* Fila de 4 tarjetas KPI grandes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* KPI 1: Consumo del Mes */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                <span>Consumo del Mes</span>
                <Gauge className="w-4 h-4 text-sky-600" />
              </div>
              <p className="text-3xl font-extrabold text-slate-900 mt-2">
                {registroActivo ? registroActivo.consumo_kwh.toFixed(0) : '—'}{' '}
                <span className="text-sm font-semibold text-sky-700">kWh</span>
              </p>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <span>Periodo {registroActivo?.periodo || '—'}</span>
                {registroActivo && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      registroActivo.origen === 'Factura PDF'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {registroActivo.origen}
                  </span>
                )}
              </div>
            </div>

            {/* KPI 2: Total Factura Eléctrica */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                <span>Total Factura Eléctrica</span>
                <Receipt className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-3xl font-extrabold text-emerald-700 mt-2">
                Bs. {registroActivo ? registroActivo.total_pagar_bs.toFixed(2) : '—'}
              </p>
              <p className="mt-2 text-[11px] text-slate-600 leading-snug">
                {registroActivo
                  ? `Energía Bs. ${registroActivo.importe_energia_bs.toFixed(2)} + Alumb. Bs. ${registroActivo.tasa_alumbrado_bs.toFixed(2)} + Aseo Bs. ${registroActivo.tasa_aseo_bs.toFixed(2)}`
                  : '—'}
              </p>
            </div>

            {/* KPI 3: Clima del Mes en Trinidad */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                <span className="flex items-center gap-1">
                  Clima ({registroActivo ? `${MESES_CORTO[registroActivo.mes]}/${registroActivo.anio}` : 'Trinidad'})
                  <AyudaTooltip
                    titulo="Sensación Térmica (Rothfusz)"
                    texto="Combina temperatura y humedad para reflejar el calor real que siente el cuerpo y exige más al aire acondicionado."
                  />
                </span>
                <Thermometer className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-3xl font-extrabold text-amber-700 mt-2">
                {registroActivo ? `${registroActivo.sensacion_termica_historica_c.toFixed(1)} °C` : '—'}
              </p>
              <p className="mt-2 text-xs text-slate-600">
                {registroActivo
                  ? `Sensación Térmica (Rothfusz) · Temp. media ${registroActivo.temperatura_historica_c.toFixed(1)} °C (${registroActivo.humedad_historica_pct.toFixed(0)}% HR)`
                  : climaMes
                  ? `Temp. media ${climaMes.temp_media.toFixed(1)} °C`
                  : 'Sin datos climáticos'}
              </p>
            </div>

            {/* KPI 4: Promedio Histórico del Medidor */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                <span>Promedio Histórico</span>
                <TrendingUp className="w-4 h-4 text-[#0f2942]" />
              </div>
              <p className="text-3xl font-extrabold text-[#0f2942] mt-2">
                {medidorResumen ? medidorResumen.promedio_kwh.toFixed(1) : '—'}{' '}
                <span className="text-sm font-semibold text-slate-600">kWh/mes</span>
              </p>
              <p className="mt-2 text-xs text-slate-600">
                Factura promedio: <strong>Bs. {medidorResumen ? medidorResumen.promedio_bs.toFixed(2) : '—'}</strong>/mes
              </p>
            </div>
          </div>

          {/* Fila de 2 gráficos grandes lado a lado (Recharts) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Izquierda: Evolución histórica 13 meses (kWh y Bs.) */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Evolución Histórica (13 Meses)</h3>
                  <p className="text-xs text-slate-500">Consumo (kWh) y Total Facturado (Bs.)</p>
                </div>
                <Calendar className="w-4 h-4 text-slate-400" />
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#0284c7' }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#059669' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      yAxisId="left"
                      type="monotone"
                      dataKey="consumo_kwh"
                      name="Consumo (kWh)"
                      fill="#bae6fd"
                      stroke="#0284c7"
                      strokeWidth={2}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="total_pagar_bs"
                      name="Total (Bs.)"
                      stroke="#059669"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Derecha: Barras mensuales resaltando el mes seleccionado */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Consumo Mensual Comparativo</h3>
                  <p className="text-xs text-slate-500">Haz clic en cualquier barra para seleccionar el mes</p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    onClick={(state) => {
                      const payload = (state as { activePayload?: Array<{ payload: RegistroEndeMensual }> })
                        ?.activePayload?.[0]?.payload;
                      if (payload?.periodo) {
                        onSelectPeriodo(payload.periodo);
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#cbd5e1',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="consumo_kwh" name="Consumo (kWh)" radius={[4, 4, 0, 0]} className="cursor-pointer">
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.periodo}
                          fill={entry.periodo === registroActivo?.periodo ? '#0f2942' : '#93c5fd'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Tabla inferior limpia: Historial completo de 13 meses */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Historial Completo del Medidor ({registros.length} meses)
              </h3>
              <span className="text-[11px] text-slate-400 sm:hidden">Desliza horizontalmente →</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-y border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Periodo</th>
                    <th className="py-2 px-3 text-right">Sens. Térmica</th>
                    <th className="py-2 px-3 text-right">kWh</th>
                    <th className="py-2 px-3 text-right">Energía (Bs.)</th>
                    <th className="py-2 px-3 text-right">Alumbrado (Bs.)</th>
                    <th className="py-2 px-3 text-right">Aseo (Bs.)</th>
                    <th className="py-2 px-3 text-right">Total (Bs.)</th>
                    <th className="py-2 px-3 text-right">Origen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {registros.map((r) => {
                    const activo = r.periodo === registroActivo?.periodo;
                    return (
                      <tr
                        key={r.periodo}
                        onClick={() => onSelectPeriodo(r.periodo)}
                        className={`cursor-pointer transition ${
                          activo ? 'bg-sky-50 font-semibold text-[#0f2942]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2 px-3">{r.periodo}</td>
                        <td className="py-2 px-3 text-right text-amber-700 font-medium">
                          {r.sensacion_termica_historica_c.toFixed(1)} °C
                        </td>
                        <td className="py-2 px-3 text-right">{r.consumo_kwh.toFixed(0)}</td>
                        <td className="py-2 px-3 text-right">Bs. {r.importe_energia_bs.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">Bs. {r.tasa_alumbrado_bs.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right">Bs. {r.tasa_aseo_bs.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right font-bold">Bs. {r.total_pagar_bs.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right text-[11px] text-slate-500">{r.origen}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
