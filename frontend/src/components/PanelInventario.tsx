import { useState } from 'react';
import {
  Plus,
  Trash2,
  Snowflake,
  Zap,
  Fan,
  Tv,
  ShieldCheck,
  Home,
  History,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
} from 'lucide-react';
import type {
  EquipoCatalogo,
  EquipoUsuario,
  HistoricoMesResponse,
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
  mesHistoricoNombre: string;
  historicoMes: HistoricoMesResponse | null;
  cargandoMes: boolean;
}

const TIPO_LABEL: Record<string, string> = {
  aire_acondicionado: 'Climatización (A/C)',
  refrigeracion: 'Refrigeración',
  ventilacion: 'Ventilación',
  base: 'Carga Base / Otros',
};

function TipoIcon({ tipo }: { tipo: string }) {
  if (tipo === 'aire_acondicionado') return <Snowflake className="w-4 h-4 text-cyan-400" />;
  if (tipo === 'refrigeracion') return <Zap className="w-4 h-4 text-emerald-400" />;
  if (tipo === 'ventilacion') return <Fan className="w-4 h-4 text-amber-400" />;
  return <Tv className="w-4 h-4 text-indigo-400" />;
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
  mesHistoricoNombre,
  historicoMes,
  cargandoMes,
}: Props) {
  const [filtroTipo, setFiltroTipo] = useState<string>('todos');
  const [historicoAbierto, setHistoricoAbierto] = useState<boolean>(true);
  const [tabHistorico, setTabHistorico] = useState<'mes' | 'medidor'>('mes');
  const [ordenMes, setOrdenMes] = useState<'consumo' | 'hogar'>('consumo');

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
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Panel 1
          </span>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Home className="w-5 h-5 text-cyan-400" />
            Mi Hogar (Inventario)
          </h2>
        </div>
      </div>

      {/* Selector de medidor de la muestra empírica */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="selector-medidor" className="text-xs font-medium text-slate-300">
            Cargar perfil de medidor (SQLite)
          </label>
          {historicoMedidor && (
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                historicoMedidor.tipo_perfil === 'Inventario real verificado'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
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
          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
        >
          <option value="">Hogar personalizado (vacío/manual)</option>
          {hogares.map((h) => (
            <option key={h.hogar_id} value={h.codigo_medidor}>
              {h.alias} ({h.codigo_medidor}) · Prom. {h.promedio_kwh} kWh/mes
            </option>
          ))}
        </select>
        {cargandoMedidor && (
          <p className="text-[11px] text-cyan-400 animate-pulse">
            Cargando perfil e histórico del medidor...
          </p>
        )}
      </div>

      {/* Bloque interactivo de histórico real (Por mes vs. Por medidor) */}
      <div className="bg-slate-950/70 border border-slate-800 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setHistoricoAbierto((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-900/60 transition cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
              <History className="w-3.5 h-3.5 shrink-0" />
              <span>Histórico real de consumo ({mesHistoricoNombre})</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {tabHistorico === 'mes' && historicoMes
                ? historicoMes.total_registros > 0
                  ? `${historicoMes.total_registros} hogares · Prom. ${historicoMes.promedio_kwh} kWh · Bs. ${historicoMes.promedio_bs.toFixed(0)}`
                  : `${historicoMes.mes_nombre} sin registros en la muestra`
                : historicoMedidor
                ? `${historicoMedidor.codigo_medidor} · Prom. ${historicoMedidor.promedio_kwh} kWh/mes · ${historicoMedidor.total_facturas} facturas`
                : 'Selecciona un medidor para ver sus 10 periodos'}
            </p>
          </div>
          {historicoAbierto ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {historicoAbierto && (
          <div className="border-t border-slate-800 p-3 space-y-2.5">
            {/* Pestañas rápidas */}
            <div className="grid grid-cols-2 gap-1.5 bg-slate-900/80 p-1 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setTabHistorico('mes')}
                className={`text-[11px] py-1 px-2 rounded-md font-medium transition cursor-pointer truncate ${
                  tabHistorico === 'mes'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Todos los hogares ({mesHistoricoNombre})
              </button>
              <button
                type="button"
                onClick={() => setTabHistorico('medidor')}
                className={`text-[11px] py-1 px-2 rounded-md font-medium transition cursor-pointer truncate ${
                  tabHistorico === 'medidor'
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Histórico del medidor
              </button>
            </div>

            {tabHistorico === 'mes' ? (
              cargandoMes ? (
                <p className="text-[11px] text-cyan-400 animate-pulse py-3 text-center">
                  Cargando lecturas reales de {mesHistoricoNombre}...
                </p>
              ) : !historicoMes || historicoMes.total_registros === 0 ? (
                <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3 text-center text-[11px] text-slate-400">
                  El mes de <strong className="text-slate-200">{historicoMes?.mes_nombre || mesHistoricoNombre}</strong> no forma parte de los 10 periodos facturados de la muestra.
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Resumen compacto + botón de orden */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[11px]">
                    <div className="text-slate-300">
                      Prom: <strong className="text-white">{historicoMes.promedio_kwh} kWh</strong> (Bs.{' '}
                      {historicoMes.promedio_bs.toFixed(0)}) · Rango:{' '}
                      <span className="text-slate-200">
                        {historicoMes.min_kwh}–{historicoMes.max_kwh} kWh
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOrdenMes((o) => (o === 'consumo' ? 'hogar' : 'consumo'))}
                      className="flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3 h-3" />
                      {ordenMes === 'consumo' ? 'Mayor consumo' : 'N° de hogar'}
                    </button>
                  </div>

                  {/* Lista desplazable interactiva de hogares del mes */}
                  <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                    {[...historicoMes.hogares]
                      .sort((a, b) =>
                        ordenMes === 'consumo'
                          ? b.consumo_kwh - a.consumo_kwh
                          : a.hogar_id - b.hogar_id
                      )
                      .map((row) => {
                        const activo = medidorSeleccionado === row.medidor;
                        const pct = Math.min(
                          100,
                          Math.round((row.consumo_kwh / Math.max(1, historicoMes.max_kwh)) * 100)
                        );
                        return (
                          <button
                            key={`${row.hogar_id}-${row.periodo}`}
                            type="button"
                            onClick={() => onSelectMedidor(row.medidor)}
                            className={`w-full text-left rounded-lg px-2.5 py-1.5 border transition cursor-pointer ${
                              activo
                                ? 'bg-cyan-500/15 border-cyan-400/60'
                                : 'bg-slate-900/60 border-slate-800/80 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <div className="min-w-0 flex items-center gap-1.5">
                                <span className={`font-semibold truncate ${activo ? 'text-cyan-200' : 'text-slate-100'}`}>
                                  {row.hogar}
                                </span>
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  ({row.medidor})
                                </span>
                                {row.atipica && (
                                  <span className="text-[9px] px-1 rounded bg-rose-500/20 text-rose-300 shrink-0">
                                    atíp.
                                  </span>
                                )}
                              </div>
                              <div className="shrink-0 text-right">
                                <span className="font-bold text-slate-100">{row.consumo_kwh.toFixed(0)} kWh</span>
                                <span className="text-slate-400 ml-1.5">· Bs. {row.total_pagar_bs.toFixed(0)}</span>
                              </div>
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    row.atipica ? 'bg-rose-400' : activo ? 'bg-cyan-300' : 'bg-cyan-500/80'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="text-[10px] text-slate-500 shrink-0">
                                {row.dias_facturados}d
                              </span>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )
            ) : !historicoMedidor ? (
              <p className="text-[11px] text-slate-400 py-3 text-center">
                Selecciona un medidor en el desplegable superior o haz clic en un hogar de la pestaña mensual.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-[11px] text-left">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-1">Periodo</th>
                      <th className="py-1 text-right">Días</th>
                      <th className="py-1 text-right">kWh</th>
                      <th className="py-1 text-right">Bs.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-200">
                    {historicoMedidor.facturas.map((f) => {
                      const pct = Math.min(
                        100,
                        Math.round((f.consumo_kwh / Math.max(1, historicoMedidor.maximo_kwh)) * 100)
                      );
                      return (
                        <tr key={f.periodo} className={f.es_atipico_desocupado ? 'text-rose-300/90' : ''}>
                          <td className="py-1 pr-2">
                            <div className="flex items-center gap-1.5">
                              <span>{f.periodo}</span>
                              {f.es_atipico_desocupado && (
                                <span className="text-[9px] px-1 rounded bg-rose-500/20 text-rose-300">
                                  atíp.
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-1 text-right text-slate-400">{f.dias_facturados}</td>
                          <td className="py-1 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <span className="w-10 h-1.5 bg-slate-800 rounded-full overflow-hidden hidden sm:inline-block">
                                <span
                                  className="block h-full bg-cyan-400 rounded-full"
                                  style={{ width: `${pct}%` }}
                                />
                              </span>
                              <span className="font-medium">{f.consumo_kwh.toFixed(0)}</span>
                            </div>
                          </td>
                          <td className="py-1 text-right">{f.total_pagar_bs.toFixed(1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interruptor Tarifa Dignidad */}
      <div className="flex items-center justify-between gap-3 bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className={`w-5 h-5 ${tarifaDignidad ? 'text-emerald-400' : 'text-slate-500'}`} />
          <div>
            <p className="text-sm font-medium text-slate-100">Tarifa Dignidad (25% desc.)</p>
            <p className="text-xs text-slate-400">Aplica automáticamente si consumo ≤ 70 kWh/mes</p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={tarifaDignidad}
          onClick={() => onToggleTarifaDignidad(!tarifaDignidad)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
            tarifaDignidad ? 'bg-emerald-500' : 'bg-slate-700'
          }`}
        >
          <span
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
              tarifaDignidad ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Selector visual del catálogo */}
      <div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {['todos', 'aire_acondicionado', 'refrigeracion', 'ventilacion', 'base'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFiltroTipo(t)}
              className={`text-xs px-2.5 py-1 rounded-full transition cursor-pointer ${
                filtroTipo === t
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-medium'
                  : 'bg-slate-800/80 text-slate-400 hover:text-slate-200 border border-slate-700/60'
              }`}
            >
              {t === 'todos' ? 'Todos' : TIPO_LABEL[t]}
            </button>
          ))}
        </div>

        <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
          {catalogoFiltrado.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => agregarDesdeCatalogo(item)}
              className="flex items-center justify-between gap-2 text-left p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/40 transition cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <TipoIcon tipo={item.tipo} />
                  <span className="text-xs font-medium text-slate-100 truncate">{item.nombre}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {item.potencia_nominal_kw} kW · {item.tecnologia}
                  {item.capacidad_btu ? ` · ${(item.capacidad_btu / 1000).toFixed(0)}k BTU` : ''}
                </p>
              </div>
              <Plus className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 shrink-0" />
            </button>
          ))}
        </div>
      </div>

      {/* Lista de equipos activos del hogar */}
      <div className="border-t border-slate-800 pt-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Equipos en el hogar ({equipos.length})
          </h3>
        </div>

        {equipos.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Agrega equipos desde el catálogo superior para iniciar la simulación.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {equipos.map((eq) => (
              <div
                key={eq.uid}
                className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <TipoIcon tipo={eq.tipo} />
                    <span className="text-xs font-semibold text-slate-100 truncate">{eq.nombre}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => eliminarEquipo(eq.uid)}
                    className="text-slate-500 hover:text-rose-400 transition cursor-pointer"
                    title="Eliminar equipo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 xl:grid-cols-4 gap-2 text-[11px]">
                  <label className="flex flex-col gap-0.5 text-slate-400">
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
                      className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-400">
                    Pot. (kW)
                    <input
                      type="number"
                      step={0.05}
                      min={0.01}
                      value={eq.potencia_kw}
                      onChange={(e) =>
                        actualizarEquipo(eq.uid, { potencia_kw: Math.max(0.01, Number(e.target.value) || 0.05) })
                      }
                      className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-400">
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
                      className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-slate-100"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-400">
                    Tecnología
                    <select
                      value={eq.tecnologia}
                      onChange={(e) =>
                        actualizarEquipo(eq.uid, {
                          tecnologia: e.target.value as 'Convencional' | 'Inverter',
                        })
                      }
                      className="bg-slate-900 border border-slate-700 rounded-md px-1.5 py-1 text-slate-100"
                    >
                      <option value="Convencional">On/Off</option>
                      <option value="Inverter">Inverter</option>
                    </select>
                  </label>
                </div>

                {eq.tipo === 'aire_acondicionado' && (
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/70">
                    <span>Termostato (Setpoint): <strong className="text-cyan-300">{eq.temp_setpoint}°C</strong></span>
                    <input
                      type="range"
                      min={18}
                      max={28}
                      step={0.5}
                      value={eq.temp_setpoint}
                      onChange={(e) => actualizarEquipo(eq.uid, { temp_setpoint: Number(e.target.value) })}
                      className="w-28 accent-cyan-400"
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
