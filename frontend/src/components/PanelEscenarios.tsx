import { Thermometer, Droplets, Calendar, Flame, CloudSnow } from 'lucide-react';
import { AyudaTooltip } from './AyudaTooltip';
import type { EscenarioClimatico, SimulacionResponse } from '../types';

interface Props {
  escenarios: EscenarioClimatico[];
  mesSeleccionado: number | null;
  temperatura: number;
  humedad: number;
  diasMes: number;
  simulacion: SimulacionResponse | null;
  cargando: boolean;
  onSelectMes: (esc: EscenarioClimatico) => void;
  onChangeTemperatura: (t: number) => void;
  onChangeHumedad: (h: number) => void;
  onChangeDias: (d: number) => void;
}

export function PanelEscenarios({
  escenarios,
  mesSeleccionado,
  temperatura,
  humedad,
  diasMes,
  simulacion,
  cargando,
  onSelectMes,
  onChangeTemperatura,
  onChangeHumedad,
  onChangeDias,
}: Props) {
  const clima = simulacion?.clima_evaluado;

  const riesgoColor =
    clima?.nivel_riesgo === 'Peligro Extremo' || clima?.nivel_riesgo === 'Peligro'
      ? 'bg-rose-50 border-rose-200 text-rose-800'
      : clima?.nivel_riesgo === 'Precaución Extrema'
      ? 'bg-amber-50 border-amber-200 text-amber-800'
      : clima?.nivel_riesgo === 'Precaución'
      ? 'bg-yellow-50 border-yellow-200 text-yellow-800'
      : 'bg-emerald-50 border-emerald-200 text-emerald-800';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-600">
            Paso 2
          </span>
          <h2 className="text-lg font-bold text-[#0f2942] flex items-center gap-2">
            <Thermometer className="w-5 h-5 text-amber-600" />
            Clima y Escenario en Trinidad
          </h2>
        </div>
        {cargando && (
          <span className="text-xs font-semibold text-sky-700 animate-pulse">Calculando...</span>
        )}
      </div>

      {/* Selector de 12 meses reales */}
      <div>
        <p className="text-xs font-medium text-slate-600 mb-2">Meses históricos de Trinidad:</p>
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
          {escenarios.map((esc) => {
            const active = mesSeleccionado === esc.mes_numero;
            return (
              <button
                key={esc.id}
                type="button"
                onClick={() => onSelectMes(esc)}
                className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-[#0f2942] border-[#0f2942] text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                }`}
              >
                <div>{esc.mes_nombre.slice(0, 3)}</div>
                <div className={`text-[10px] ${active ? 'text-sky-200' : 'text-slate-500'}`}>
                  {esc.temp_media}°C
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Escenarios extremos rápidos */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => {
            onChangeTemperatura(23.4);
            onChangeHumedad(75);
          }}
          className="text-xs px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 flex items-center gap-1 cursor-pointer"
        >
          <CloudSnow className="w-3.5 h-3.5" /> Surazo (23.4°C)
        </button>
        <button
          type="button"
          onClick={() => {
            onChangeTemperatura(38.0);
            onChangeHumedad(70);
          }}
          className="text-xs px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 hover:bg-orange-100 flex items-center gap-1 cursor-pointer"
        >
          <Flame className="w-3.5 h-3.5" /> Ola de Calor 38°C
        </button>
        <button
          type="button"
          onClick={() => {
            onChangeTemperatura(41.3);
            onChangeHumedad(70);
          }}
          className="text-xs px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100 flex items-center gap-1 cursor-pointer"
        >
          <Flame className="w-3.5 h-3.5" /> Ola Extrema 41.3°C
        </button>
      </div>

      {/* Sliders interactivos */}
      <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-700 flex items-center gap-1.5">
              <Thermometer className="w-3.5 h-3.5 text-amber-600" /> Temperatura media ambiente
            </span>
            <span className="font-bold text-slate-900">{temperatura.toFixed(1)} °C</span>
          </div>
          <input
            type="range"
            min={14}
            max={43}
            step={0.1}
            value={temperatura}
            onChange={(e) => onChangeTemperatura(Number(e.target.value))}
            className="w-full accent-[#0f2942]"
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
            onChange={(e) => onChangeHumedad(Number(e.target.value))}
            className="w-full accent-sky-600"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" /> Días facturados del ciclo
            </span>
            <span className="font-bold text-slate-900">{diasMes} días</span>
          </div>
          <input
            type="range"
            min={22}
            max={37}
            step={1}
            value={diasMes}
            onChange={(e) => onChangeDias(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
        </div>
      </div>

      {/* Resultado Rothfusz */}
      {clima && (
        <div className={`rounded-xl border p-3.5 ${riesgoColor}`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-semibold opacity-80 flex items-center gap-1">
                Índice de Calor (Rothfusz NOAA)
                <AyudaTooltip
                  titulo="Sensación Térmica (Rothfusz)"
                  texto="Combina temperatura y humedad para reflejar el calor real que siente el cuerpo y exige más al aire acondicionado."
                />
              </p>
              <p className="text-2xl font-extrabold">{clima.sensacion_termica_c.toFixed(1)} °C</p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/75">
              {clima.nivel_riesgo}
            </span>
          </div>
          <p className="text-xs mt-1.5">{clima.efecto_fisiologico}</p>
        </div>
      )}

      {/* Desglose por equipo y ciclo de trabajo */}
      <div className="border-t border-slate-200 pt-3">
        <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
          <span>Consumo mensual proyectado</span>
          <span className="text-base font-bold text-[#0f2942]">
            {simulacion ? `${simulacion.consumo_total_kwh} kWh` : '0.0 kWh'}
          </span>
        </div>
        {!simulacion || simulacion.detalle_equipos.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-3 bg-slate-50 rounded-lg border border-dashed border-slate-200">
            Sin equipos activos para calcular consumo.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
            {simulacion.detalle_equipos.map((d, idx) => (
              <div
                key={`${d.nombre}-${idx}`}
                className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-200"
              >
                <span className="text-slate-700 truncate pr-2">
                  {d.cantidad > 1 ? `${d.cantidad}× ` : ''}
                  {d.nombre}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  {(d.tipo === 'aire_acondicionado' || d.tipo === 'refrigeracion') && (
                    <span className="text-[11px] font-medium text-sky-700">
                      Ciclo {(d.factor_carga_calculado * 100).toFixed(0)}%
                    </span>
                  )}
                  <span className="font-semibold text-slate-900 w-16 text-right">
                    {d.kwh_mes.toFixed(1)} kWh
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
