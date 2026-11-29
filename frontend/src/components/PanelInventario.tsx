import { useState } from 'react';
import { Plus, Trash2, Snowflake, Zap, Fan, Tv, ShieldCheck, Home } from 'lucide-react';
import type {
  EquipoCatalogo,
  EquipoUsuario,
  HogarHistoricoResponse,
  HogarMedidorResumen,
} from '../types';

interface Props {
  catalogo: EquipoCatalogo[];
  equipos: EquipoUsuario[];
  onChangeEquipos: (next: EquipoUsuario[]) => void;
  tarifaDignidad: boolean;
  onToggleTarifaDignidad: (v: boolean) => void;
  hogares: HogarMedidorResumen[];
  medidorSeleccionado: string;
  historicoMedidor: HogarHistoricoResponse | null;
  cargandoMedidor: boolean;
  onSelectMedidor: (codigo: string) => void;
}

const TIPO_LABEL: Record<string, string> = {
  aire_acondicionado: 'Climatización (A/C)',
  refrigeracion: 'Refrigeración',
  ventilacion: 'Ventilación',
  base: 'Otros Equipos',
};

function TipoIcon({ tipo }: { tipo: string }) {
  if (tipo === 'aire_acondicionado') return <Snowflake className="w-4 h-4 text-sky-600 shrink-0" />;
  if (tipo === 'refrigeracion') return <Zap className="w-4 h-4 text-emerald-600 shrink-0" />;
  if (tipo === 'ventilacion') return <Fan className="w-4 h-4 text-amber-600 shrink-0" />;
  return <Tv className="w-4 h-4 text-indigo-600 shrink-0" />;
}

export function PanelInventario({
  catalogo,
  equipos,
  onChangeEquipos,
  tarifaDignidad,
  onToggleTarifaDignidad,
  hogares,
  medidorSeleccionado,
  historicoMedidor,
  cargandoMedidor,
  onSelectMedidor,
}: Props) {
  const [filtroTipo, setFiltroTipo] = useState<string>('todos');

  const catalogoFiltrado =
    filtroTipo === 'todos' ? catalogo : catalogo.filter((c) => c.tipo === filtroTipo);

  const agregarDesdeCatalogo = (item: EquipoCatalogo) => {
    const nuevo: EquipoUsuario = {
      uid: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      nombre: item.nombre,
      tipo: item.tipo,
      cantidad: 1,
      potencia_kw: item.potencia_nominal_kw,
      tecnologia: item.tecnologia,
      horas_dia: item.tipo === 'refrigeracion' ? 24 : item.tipo === 'aire_acondicionado' ? 8 : 5,
      temp_setpoint: item.temperatura_confort_defecto || 24,
    };
    onChangeEquipos([...equipos, nuevo]);
  };

  const actualizarEquipo = (uid: string, patch: Partial<EquipoUsuario>) => {
    onChangeEquipos(equipos.map((eq) => (eq.uid === uid ? { ...eq, ...patch } : eq)));
  };

  const eliminarEquipo = (uid: string) => {
    onChangeEquipos(equipos.filter((eq) => eq.uid !== uid));
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 shadow-sm">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-sky-700">
          Paso 1
        </span>
        <h2 className="text-lg font-bold text-[#0f2942] flex items-center gap-2">
          <Home className="w-5 h-5 text-sky-600" />
          Electrodomésticos del Hogar
        </h2>
      </div>

      {/* Selector de hogar de referencia */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="selector-medidor" className="text-xs font-semibold text-slate-700">
            Cargar hogar de referencia
          </label>
          {historicoMedidor && (
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                historicoMedidor.tipo_perfil === 'Inventario real verificado'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {historicoMedidor.tipo_perfil}
            </span>
          )}
        </div>
        <select
          id="selector-medidor"
          value={medidorSeleccionado}
          disabled={cargandoMedidor}
          onChange={(e) => onSelectMedidor(e.target.value)}
          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:border-[#0f2942]"
        >
          <option value="">Hogar personalizado (vacío/manual)</option>
          {hogares.map((h) => (
            <option key={h.hogar_id} value={h.codigo_medidor}>
              {h.alias} ({h.codigo_medidor}) · Prom. {h.promedio_kwh} kWh/mes
            </option>
          ))}
        </select>
        {cargandoMedidor && (
          <p className="text-[11px] text-sky-700 animate-pulse">
            Cargando equipos del hogar seleccionado...
          </p>
        )}
      </div>

      {/* Interruptor Tarifa Dignidad */}
      <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className={`w-5 h-5 ${tarifaDignidad ? 'text-emerald-600' : 'text-slate-400'}`} />
          <div>
            <p className="text-sm font-semibold text-slate-900">Tarifa Dignidad (25% desc.)</p>
            <p className="text-xs text-slate-500">Aplica automáticamente si el consumo es ≤ 70 kWh/mes</p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={tarifaDignidad}
          onClick={() => onToggleTarifaDignidad(!tarifaDignidad)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
            tarifaDignidad ? 'bg-emerald-600' : 'bg-slate-300'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
              tarifaDignidad ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Catálogo para añadir equipos */}
      <div>
        <p className="text-xs font-semibold text-slate-700 mb-2">Añadir electrodomésticos desde el catálogo:</p>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {['todos', 'aire_acondicionado', 'refrigeracion', 'ventilacion', 'base'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFiltroTipo(t)}
              className={`text-xs px-2.5 py-1 rounded-full transition cursor-pointer ${
                filtroTipo === t
                  ? 'bg-[#0f2942] text-white font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              {t === 'todos' ? 'Todos' : TIPO_LABEL[t]}
            </button>
          ))}
        </div>

        <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
          {catalogoFiltrado.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => agregarDesdeCatalogo(item)}
              className="flex items-center justify-between gap-2 text-left p-2.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 transition cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <TipoIcon tipo={item.tipo} />
                  <span className="text-xs font-semibold text-slate-800 truncate">{item.nombre}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {item.potencia_nominal_kw} kW · {item.tecnologia === 'Convencional' ? 'On/Off' : item.tecnologia}
                  {item.capacidad_btu ? ` · ${(item.capacidad_btu / 1000).toFixed(0)}k BTU` : ''}
                </p>
              </div>
              <Plus className="w-4 h-4 text-slate-400 group-hover:text-[#0f2942] shrink-0" />
            </button>
          ))}
        </div>
      </div>

      {/* Lista de equipos activos del hogar */}
      <div className="border-t border-slate-200 pt-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Equipos activos en el hogar ({equipos.length})
          </h3>
        </div>

        {equipos.length === 0 ? (
          <p className="text-xs text-slate-500 py-5 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
            Agrega equipos desde el catálogo superior para iniciar el cálculo.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {equipos.map((eq) => (
              <div
                key={eq.uid}
                className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TipoIcon tipo={eq.tipo} />
                    <span className="text-xs font-bold text-slate-900 truncate">{eq.nombre}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => eliminarEquipo(eq.uid)}
                    className="text-slate-400 hover:text-rose-600 transition cursor-pointer"
                    title="Eliminar equipo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 text-[11px]">
                  <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                    Cant.
                    <input
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      value={eq.cantidad}
                      onChange={(e) =>
                        actualizarEquipo(eq.uid, { cantidad: Math.max(1, Math.round(Number(e.target.value)) || 1) })
                      }
                      className="bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-900"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                    Pot. (kW)
                    <input
                      type="number"
                      step={0.05}
                      min={0.01}
                      value={eq.potencia_kw}
                      onChange={(e) =>
                        actualizarEquipo(eq.uid, { potencia_kw: Math.max(0.01, Number(e.target.value) || 0.05) })
                      }
                      className="bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-900"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                    Horas/día
                    <input
                      type="number"
                      step={0.5}
                      min={0}
                      max={24}
                      value={eq.horas_dia}
                      onChange={(e) =>
                        actualizarEquipo(eq.uid, {
                          horas_dia: Math.min(24, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className="bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-900"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                    Tecnología
                    <select
                      value={eq.tecnologia}
                      onChange={(e) =>
                        actualizarEquipo(eq.uid, {
                          tecnologia: e.target.value as 'Convencional' | 'Inverter',
                        })
                      }
                      className="bg-white border border-slate-300 rounded-md px-1.5 py-1 text-slate-900"
                    >
                      <option value="Convencional">On/Off</option>
                      <option value="Inverter">Inverter</option>
                    </select>
                  </label>
                </div>

                {eq.tipo === 'aire_acondicionado' && (
                  <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1.5 border-t border-slate-200">
                    <span>
                      Termostato (Setpoint): <strong className="text-[#0f2942]">{eq.temp_setpoint}°C</strong>
                    </span>
                    <input
                      type="range"
                      min={18}
                      max={28}
                      step={0.5}
                      value={eq.temp_setpoint}
                      onChange={(e) => actualizarEquipo(eq.uid, { temp_setpoint: Number(e.target.value) })}
                      className="w-32 accent-[#0f2942]"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
