import { useState } from 'react';
import { BarChart3, Download, Settings, Table2 } from 'lucide-react';
import { api } from '../api';
import type { MedidorEndeHistoricoResponse, MedidorEndeResumen, ValidacionMapeResponse } from '../types';
import { PanelCientifico } from './PanelCientifico';
import { AyudaTooltip } from './AyudaTooltip';

interface Props {
  medidores: MedidorEndeResumen[];
  historico: MedidorEndeHistoricoResponse | null;
  validacion: ValidacionMapeResponse | null;
  cargandoVal: boolean;
  onRecargarVal: () => void;
  onOpenTarifas: () => void;
}

function descargarCsv(filename: string, rows: string[][]) {
  const csvContent =
    '\uFEFF' +
    rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function DatosValidacionView({
  medidores,
  historico,
  validacion,
  cargandoVal,
  onRecargarVal,
  onOpenTarifas,
}: Props) {
  const [subTab, setSubTab] = useState<'datos' | 'tribunal' | 'tarifas'>('datos');
  const [exportandoTodos, setExportandoTodos] = useState(false);

  const handleExportarMedidorActual = () => {
    if (!historico) return;
    const header = [
      'Medidor',
      'Codigo_Consumidor',
      'Zona',
      'Periodo',
      'kWh',
      'Energia_Bs',
      'Alumbrado_Bs',
      'Aseo_Bs',
      'Total_Bs',
      'Origen',
    ];
    const body = historico.registros.map((r) => [
      historico.medidor.numero_medidor,
      historico.medidor.codigo_consumidor,
      historico.medidor.zona_direccion,
      r.periodo,
      r.consumo_kwh.toFixed(2),
      r.importe_energia_bs.toFixed(2),
      r.tasa_alumbrado_bs.toFixed(2),
      r.tasa_aseo_bs.toFixed(2),
      r.total_pagar_bs.toFixed(2),
      r.origen,
    ]);
    descargarCsv(`ende_medidor_${historico.medidor.numero_medidor}.csv`, [header, ...body]);
  };

  const handleExportarTodos = async () => {
    setExportandoTodos(true);
    try {
      const header = [
        'Medidor',
        'Codigo_Consumidor',
        'Zona',
        'Periodo',
        'kWh',
        'Energia_Bs',
        'Alumbrado_Bs',
        'Aseo_Bs',
        'Total_Bs',
        'Origen',
      ];
      const detalles = await Promise.all(
        medidores.map((m) => api.getHistoricoMedidorEnde(m.codigo_consumidor))
      );
      const body: string[][] = [];
      for (const d of detalles) {
        for (const r of d.registros) {
          body.push([
            d.medidor.numero_medidor,
            d.medidor.codigo_consumidor,
            d.medidor.zona_direccion,
            r.periodo,
            r.consumo_kwh.toFixed(2),
            r.importe_energia_bs.toFixed(2),
            r.tasa_alumbrado_bs.toFixed(2),
            r.tasa_aseo_bs.toFixed(2),
            r.total_pagar_bs.toFixed(2),
            r.origen,
          ]);
        }
      }
      descargarCsv(`ende_${medidores.length}_medidores_historico.csv`, [header, ...body]);
    } finally {
      setExportandoTodos(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-pestañas internas */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 shadow-sm flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('datos')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
            subTab === 'datos'
              ? 'bg-[#0f2942] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Table2 className="w-4 h-4" /> Tabla de Datos + Exportar CSV
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('tribunal');
            if (!validacion) onRecargarVal();
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
            subTab === 'tribunal'
              ? 'bg-[#0f2942] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <BarChart3 className="w-4 h-4" /> Tribunal View (Validación MAPE)
        </button>
        <div className="flex items-center px-1">
          <AyudaTooltip
            titulo="¿Qué es MAPE?"
            texto="Es el porcentaje de error promedio entre lo estimado y las facturas reales (menor porcentaje = mayor precisión)."
          />
        </div>
        <button
          type="button"
          onClick={() => setSubTab('tarifas')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
            subTab === 'tarifas'
              ? 'bg-[#0f2942] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Settings className="w-4 h-4" /> Pliego Tarifario (AETN 666/2023)
        </button>
      </div>

      {subTab === 'datos' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Tabla de Datos — {historico ? `Medidor ${historico.medidor.numero_medidor} (Cód. ${historico.medidor.codigo_consumidor})` : 'Sin medidor'}
              </h3>
              <p className="text-xs text-slate-500">
                {historico ? `${historico.medidor.zona_direccion} · ${historico.registros.length} periodos` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!historico}
                onClick={handleExportarMedidorActual}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#0f2942] hover:bg-[#163a5c] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" /> Exportar CSV (Medidor Actual)
              </button>
              <button
                type="button"
                disabled={exportandoTodos || medidores.length === 0}
                onClick={handleExportarTodos}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {exportandoTodos ? `Exportando ${medidores.length} medidores...` : `Exportar CSV (${medidores.length} Medidores)`}
              </button>
            </div>
          </div>

          {historico && (
            <>
              <div className="flex justify-end sm:hidden">
                <span className="text-[11px] text-slate-400">Desliza horizontalmente →</span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Medidor</th>
                    <th className="py-2 px-3">Zona</th>
                    <th className="py-2 px-3">Periodo</th>
                    <th className="py-2 px-3 text-right">kWh</th>
                    <th className="py-2 px-3 text-right">Energía (Bs.)</th>
                    <th className="py-2 px-3 text-right">Alumbrado (Bs.)</th>
                    <th className="py-2 px-3 text-right">Aseo (Bs.)</th>
                    <th className="py-2 px-3 text-right">Total (Bs.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {historico.registros.map((r) => (
                    <tr key={r.periodo} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-medium">{historico.medidor.numero_medidor}</td>
                      <td className="py-2 px-3 text-slate-500 max-w-xs truncate">{historico.medidor.zona_direccion}</td>
                      <td className="py-2 px-3">{r.periodo}</td>
                      <td className="py-2 px-3 text-right font-semibold">{r.consumo_kwh.toFixed(0)}</td>
                      <td className="py-2 px-3 text-right">Bs. {r.importe_energia_bs.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right">Bs. {r.tasa_alumbrado_bs.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right">Bs. {r.tasa_aseo_bs.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900">Bs. {r.total_pagar_bs.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'tribunal' && (
        <PanelCientifico data={validacion} cargando={cargandoVal} onRecargar={onRecargarVal} />
      )}

      {subTab === 'tarifas' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Administración del Pliego Tarifario Domiciliario (Resolución AETN N° 666/2023)
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Edita el factor de indexación comercial, cargo mínimo base, tasa de alumbrado público y bloques escalonados en SQLite.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenTarifas}
            className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#0f2942] hover:bg-[#163a5c] text-white flex items-center gap-2 cursor-pointer"
          >
            <Settings className="w-4 h-4" /> Abrir Editor de Tarifas (SQLite)
          </button>
        </div>
      )}
    </div>
  );
}
