import { useState } from 'react';
import {
  Plus,
  Trash2,
  Snowflake,
  Wind,
  Zap,
  Fan,
  Tv,
  Droplets,
  Lightbulb,
  ShieldCheck,
  Home,
  Wifi,
  Laptop,
  Gamepad2,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import { AyudaTooltip } from './AyudaTooltip';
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

type CategoriaVisual =
  | 'climatizacion'
  | 'refrigeracion'
  | 'iluminacion_red'
  | 'tv_oficina'
  | 'cocina_agua';

interface ItemCatalogoVisual {
  id: string;
  categoria: CategoriaVisual;
  nombre: string;
  tipo: 'aire_acondicionado' | 'refrigeracion' | 'ventilacion' | 'base';
  potencia_kw: number;
  tecnologia: 'Convencional' | 'Inverter';
  horas_dia: number;
  temp_setpoint: number;
  capacidad_btu?: number;
}

const PESTANAS_CATALOGO: Array<{ id: CategoriaVisual; label: string }> = [
  { id: 'climatizacion', label: 'Climatización' },
  { id: 'refrigeracion', label: 'Refrigeración' },
  { id: 'iluminacion_red', label: 'Iluminación y Red' },
  { id: 'tv_oficina', label: 'TV y Oficina' },
  { id: 'cocina_agua', label: 'Cocina, Lavado y Agua' },
];

const CATALOGO_INDIVIDUAL: ItemCatalogoVisual[] = [
  // 1. Climatización
  { id: 'ac-9k-conv', categoria: 'climatizacion', nombre: 'A/C 9.000 BTU (Estándar)', tipo: 'aire_acondicionado', capacidad_btu: 9000, potencia_kw: 0.85, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },
  { id: 'ac-9k-inv', categoria: 'climatizacion', nombre: 'A/C 9.000 BTU (Inverter)', tipo: 'aire_acondicionado', capacidad_btu: 9000, potencia_kw: 0.65, tecnologia: 'Inverter', horas_dia: 8, temp_setpoint: 24 },
  { id: 'ac-12k-conv', categoria: 'climatizacion', nombre: 'A/C 12.000 BTU (Estándar)', tipo: 'aire_acondicionado', capacidad_btu: 12000, potencia_kw: 1.15, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },
  { id: 'ac-12k-inv', categoria: 'climatizacion', nombre: 'A/C 12.000 BTU (Inverter)', tipo: 'aire_acondicionado', capacidad_btu: 12000, potencia_kw: 0.88, tecnologia: 'Inverter', horas_dia: 8, temp_setpoint: 24 },
  { id: 'ac-18k-conv', categoria: 'climatizacion', nombre: 'A/C 18.000 BTU (Estándar)', tipo: 'aire_acondicionado', capacidad_btu: 18000, potencia_kw: 1.80, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },
  { id: 'ac-18k-inv', categoria: 'climatizacion', nombre: 'A/C 18.000 BTU (Inverter)', tipo: 'aire_acondicionado', capacidad_btu: 18000, potencia_kw: 1.35, tecnologia: 'Inverter', horas_dia: 8, temp_setpoint: 24 },
  { id: 'ac-24k-conv', categoria: 'climatizacion', nombre: 'A/C 24.000 BTU (Estándar)', tipo: 'aire_acondicionado', capacidad_btu: 24000, potencia_kw: 2.35, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },
  { id: 'ac-24k-inv', categoria: 'climatizacion', nombre: 'A/C 24.000 BTU (Inverter)', tipo: 'aire_acondicionado', capacidad_btu: 24000, potencia_kw: 1.80, tecnologia: 'Inverter', horas_dia: 8, temp_setpoint: 24 },
  { id: 'vent-65', categoria: 'climatizacion', nombre: 'Ventilador (techo/pedestal)', tipo: 'ventilacion', potencia_kw: 0.065, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },

  // 2. Refrigeración
  { id: 'ref-180', categoria: 'refrigeracion', nombre: 'Heladera / Refrigerador', tipo: 'refrigeracion', potencia_kw: 0.18, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: 4 },
  { id: 'freezer-220', categoria: 'refrigeracion', nombre: 'Freezer / Congelador', tipo: 'refrigeracion', potencia_kw: 0.22, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: -18 },
  { id: 'disp-100', categoria: 'refrigeracion', nombre: 'Dispensador de agua', tipo: 'refrigeracion', potencia_kw: 0.10, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: 8 },

  // 3. Iluminación y Red
  { id: 'led-12', categoria: 'iluminacion_red', nombre: 'Foco LED', tipo: 'base', potencia_kw: 0.012, tecnologia: 'Convencional', horas_dia: 5, temp_setpoint: 24 },
  { id: 'router-12', categoria: 'iluminacion_red', nombre: 'Router Wi-Fi', tipo: 'base', potencia_kw: 0.012, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: 24 },
  { id: 'cargador-15', categoria: 'iluminacion_red', nombre: 'Cargadores celulares', tipo: 'base', potencia_kw: 0.015, tecnologia: 'Convencional', horas_dia: 3, temp_setpoint: 24 },

  // 4. TV y Oficina
  { id: 'tv-100', categoria: 'tv_oficina', nombre: 'Smart TV', tipo: 'base', potencia_kw: 0.10, tecnologia: 'Convencional', horas_dia: 4, temp_setpoint: 24 },
  { id: 'pc-250', categoria: 'tv_oficina', nombre: 'PC de escritorio', tipo: 'base', potencia_kw: 0.25, tecnologia: 'Convencional', horas_dia: 4, temp_setpoint: 24 },
  { id: 'laptop-60', categoria: 'tv_oficina', nombre: 'Laptop', tipo: 'base', potencia_kw: 0.06, tecnologia: 'Convencional', horas_dia: 4, temp_setpoint: 24 },
  { id: 'consola-150', categoria: 'tv_oficina', nombre: 'Consola de videojuegos', tipo: 'base', potencia_kw: 0.15, tecnologia: 'Convencional', horas_dia: 2, temp_setpoint: 24 },

  // 5. Cocina, Lavado y Agua
  { id: 'lavadora-500', categoria: 'cocina_agua', nombre: 'Lavadora automática', tipo: 'base', potencia_kw: 0.50, tecnologia: 'Convencional', horas_dia: 0.5, temp_setpoint: 24 },
  { id: 'plancha-1200', categoria: 'cocina_agua', nombre: 'Plancha de ropa', tipo: 'base', potencia_kw: 1.20, tecnologia: 'Convencional', horas_dia: 0.25, temp_setpoint: 24 },
  { id: 'micro-1200', categoria: 'cocina_agua', nombre: 'Microondas', tipo: 'base', potencia_kw: 1.20, tecnologia: 'Convencional', horas_dia: 0.25, temp_setpoint: 24 },
  { id: 'licuadora-400', categoria: 'cocina_agua', nombre: 'Licuadora', tipo: 'base', potencia_kw: 0.40, tecnologia: 'Convencional', horas_dia: 0.15, temp_setpoint: 24 },
  { id: 'olla-1000', categoria: 'cocina_agua', nombre: 'Olla arrocera / Hervidor', tipo: 'base', potencia_kw: 1.00, tecnologia: 'Convencional', horas_dia: 0.5, temp_setpoint: 24 },
  { id: 'ducha-3500', categoria: 'cocina_agua', nombre: 'Ducha eléctrica', tipo: 'base', potencia_kw: 3.50, tecnologia: 'Convencional', horas_dia: 0.35, temp_setpoint: 24 },
  { id: 'bomba-450', categoria: 'cocina_agua', nombre: 'Bomba de agua 0.5 HP', tipo: 'base', potencia_kw: 0.45, tecnologia: 'Convencional', horas_dia: 0.5, temp_setpoint: 24 },
];

function TipoIcon({ tipo, nombre = '' }: { tipo: string; nombre?: string }) {
  const n = nombre.toLowerCase();
  if (tipo === 'aire_acondicionado') return <Wind className="w-4 h-4 text-sky-600 shrink-0" />;
  if (tipo === 'refrigeracion') return <Snowflake className="w-4 h-4 text-cyan-600 shrink-0" />;
  if (tipo === 'ventilacion') return <Fan className="w-4 h-4 text-amber-600 shrink-0" />;
  if (n.includes('bomba') || n.includes('ducha') || n.includes('agua')) {
    return <Droplets className="w-4 h-4 text-sky-600 shrink-0" />;
  }
  if (n.includes('foco') || n.includes('ilumin') || n.includes('led')) {
    return <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />;
  }
  if (n.includes('router') || n.includes('wi-fi')) {
    return <Wifi className="w-4 h-4 text-sky-600 shrink-0" />;
  }
  if (n.includes('laptop') || n.includes('pc')) {
    return <Laptop className="w-4 h-4 text-indigo-600 shrink-0" />;
  }
  if (n.includes('consola')) {
    return <Gamepad2 className="w-4 h-4 text-purple-600 shrink-0" />;
  }
  if (n.includes('tv') || n.includes('electr')) {
    return <Tv className="w-4 h-4 text-indigo-600 shrink-0" />;
  }
  return <Zap className="w-4 h-4 text-slate-600 shrink-0" />;
}

function tieneTecnologiaInverter(eq: Pick<EquipoUsuario, 'tipo' | 'nombre'>): boolean {
  if (eq.tipo === 'aire_acondicionado' || eq.tipo === 'refrigeracion') return true;
  const n = eq.nombre.toLowerCase();
  return (
    n.includes('aire') ||
    n.includes('a/c') ||
    n.includes('split') ||
    n.includes('heladera') ||
    n.includes('refrigerador') ||
    n.includes('freezer') ||
    n.includes('congelador')
  );
}

function crearUid(prefijo: string): string {
  return `${prefijo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function PanelInventario({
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
  const [tabCatalogo, setTabCatalogo] = useState<CategoriaVisual>('climatizacion');
  const [customAbierto, setCustomAbierto] = useState(false);
  const [customNombre, setCustomNombre] = useState('');
  const [customWatts, setCustomWatts] = useState<number>(500);
  const [customCantidad, setCustomCantidad] = useState<number>(1);
  const [customHoras, setCustomHoras] = useState<number>(2);

  const itemsTab = CATALOGO_INDIVIDUAL.filter((c) => c.categoria === tabCatalogo);

  const agregarDesdeCatalogo = (item: ItemCatalogoVisual) => {
    const nuevo: EquipoUsuario = {
      uid: crearUid(item.id),
      nombre: item.nombre,
      tipo: item.tipo,
      cantidad: 1,
      potencia_kw: item.potencia_kw,
      tecnologia: item.tecnologia,
      horas_dia: item.horas_dia,
      temp_setpoint: item.temp_setpoint,
    };
    onChangeEquipos([...equipos, nuevo]);
  };

  const cargarPlantillaBasica = () => {
    const base: EquipoUsuario[] = [
      { uid: crearUid('tpl-led'), nombre: 'Foco LED', tipo: 'base', cantidad: 6, potencia_kw: 0.012, tecnologia: 'Convencional', horas_dia: 5, temp_setpoint: 24 },
      { uid: crearUid('tpl-wifi'), nombre: 'Router Wi-Fi', tipo: 'base', cantidad: 1, potencia_kw: 0.012, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: 24 },
      { uid: crearUid('tpl-ref'), nombre: 'Heladera / Refrigerador', tipo: 'refrigeracion', cantidad: 1, potencia_kw: 0.18, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: 4 },
      { uid: crearUid('tpl-vent'), nombre: 'Ventilador (techo/pedestal)', tipo: 'ventilacion', cantidad: 2, potencia_kw: 0.065, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },
      { uid: crearUid('tpl-tv'), nombre: 'Smart TV', tipo: 'base', cantidad: 1, potencia_kw: 0.10, tecnologia: 'Convencional', horas_dia: 4, temp_setpoint: 24 },
    ];
    onChangeEquipos(base);
  };

  const cargarPlantillaConAc = () => {
    const conAc: EquipoUsuario[] = [
      { uid: crearUid('tpl-ac'), nombre: 'A/C 12.000 BTU (Estándar)', tipo: 'aire_acondicionado', cantidad: 1, potencia_kw: 1.15, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },
      { uid: crearUid('tpl-led'), nombre: 'Foco LED', tipo: 'base', cantidad: 6, potencia_kw: 0.012, tecnologia: 'Convencional', horas_dia: 5, temp_setpoint: 24 },
      { uid: crearUid('tpl-wifi'), nombre: 'Router Wi-Fi', tipo: 'base', cantidad: 1, potencia_kw: 0.012, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: 24 },
      { uid: crearUid('tpl-ref'), nombre: 'Heladera / Refrigerador', tipo: 'refrigeracion', cantidad: 1, potencia_kw: 0.18, tecnologia: 'Convencional', horas_dia: 24, temp_setpoint: 4 },
      { uid: crearUid('tpl-vent'), nombre: 'Ventilador (techo/pedestal)', tipo: 'ventilacion', cantidad: 2, potencia_kw: 0.065, tecnologia: 'Convencional', horas_dia: 8, temp_setpoint: 24 },
      { uid: crearUid('tpl-tv'), nombre: 'Smart TV', tipo: 'base', cantidad: 1, potencia_kw: 0.10, tecnologia: 'Convencional', horas_dia: 4, temp_setpoint: 24 },
      { uid: crearUid('tpl-lav'), nombre: 'Lavadora automática', tipo: 'base', cantidad: 1, potencia_kw: 0.50, tecnologia: 'Convencional', horas_dia: 0.5, temp_setpoint: 24 },
      { uid: crearUid('tpl-mic'), nombre: 'Microondas', tipo: 'base', cantidad: 1, potencia_kw: 1.20, tecnologia: 'Convencional', horas_dia: 0.25, temp_setpoint: 24 },
    ];
    onChangeEquipos(conAc);
  };

  const agregarPersonalizado = () => {
    const nombreLimpio = customNombre.trim() || 'Equipo personalizado';
    const kw = Math.max(0.001, Number((customWatts / 1000).toFixed(3)));
    const nuevo: EquipoUsuario = {
      uid: crearUid('custom'),
      nombre: nombreLimpio,
      tipo: 'base',
      cantidad: Math.max(1, Math.round(customCantidad) || 1),
      potencia_kw: kw,
      tecnologia: 'Convencional',
      horas_dia: Math.min(24, Math.max(0, customHoras || 0)),
      temp_setpoint: 24,
    };
    onChangeEquipos([...equipos, nuevo]);
    setCustomNombre('');
    setCustomAbierto(false);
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

      {/* Selector de hogar de referencia + Plantillas rápidas */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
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

        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={cargarPlantillaBasica}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-sky-50 hover:border-sky-300 flex items-center gap-1 cursor-pointer transition"
          >
            <Sparkles className="w-3 h-3 text-sky-600" /> Plantilla: Hogar Básico
          </button>
          <button
            type="button"
            onClick={cargarPlantillaConAc}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-sky-50 hover:border-sky-300 flex items-center gap-1 cursor-pointer transition"
          >
            <Sparkles className="w-3 h-3 text-[#0f2942]" /> Plantilla: Hogar con A/C
          </button>
        </div>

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
            <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              Tarifa Dignidad (25% desc.)
              <AyudaTooltip
                titulo="Tarifa Dignidad"
                texto="Descuento del 25% sobre la energía neta para consumos domiciliarios menores o iguales a 70 kWh/mes."
              />
            </p>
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

      {/* Catálogo desglosado en 5 pestañas limpias */}
      <div className="space-y-2.5">
        <p className="text-xs font-semibold text-slate-700">Añadir electrodomésticos individuales:</p>
        <div className="flex flex-wrap gap-1.5">
          {PESTANAS_CATALOGO.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTabCatalogo(tab.id)}
              className={`text-xs px-2.5 py-1 rounded-full transition cursor-pointer ${
                tabCatalogo === tab.id
                  ? 'bg-[#0f2942] text-white font-semibold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
          {itemsTab.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => agregarDesdeCatalogo(item)}
              className="flex items-center justify-between gap-2 text-left p-2.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 transition cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <TipoIcon tipo={item.tipo} nombre={item.nombre} />
                  <span className="text-xs font-semibold text-slate-800 truncate">{item.nombre}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {Math.round(item.potencia_kw * 1000)} W ·{' '}
                  {item.horas_dia < 1
                    ? `${Math.round(item.horas_dia * 60)} min/día`
                    : `${item.horas_dia} h/día`}
                  {tieneTecnologiaInverter(item)
                    ? ` · ${item.tecnologia === 'Convencional' ? 'Estándar' : item.tecnologia}`
                    : ''}
                </p>
              </div>
              <Plus className="w-4 h-4 text-slate-400 group-hover:text-[#0f2942] shrink-0" />
            </button>
          ))}
        </div>

        {/* Botón colapsable + Agregar otro equipo */}
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
          <button
            type="button"
            onClick={() => setCustomAbierto((v) => !v)}
            className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-[#0f2942] hover:bg-slate-100 transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Agregar otro equipo (personalizado)
            </span>
            {customAbierto ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {customAbierto && (
            <div className="p-3 border-t border-slate-200 bg-white space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex flex-col gap-0.5 text-slate-600 font-medium sm:col-span-2">
                  Nombre del equipo
                  <input
                    type="text"
                    value={customNombre}
                    onChange={(e) => setCustomNombre(e.target.value)}
                    placeholder="Ej. Cafetera eléctrica, Secadora..."
                    className="bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                  />
                </label>
                <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                  Potencia (Watts)
                  <input
                    type="number"
                    min={1}
                    max={15000}
                    step={10}
                    value={customWatts}
                    onChange={(e) => setCustomWatts(Math.max(1, Number(e.target.value) || 1))}
                    className="bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                  />
                  <span className="text-[10px] font-normal text-slate-500">
                    = {(customWatts / 1000).toFixed(3)} kW
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                    Cantidad
                    <input
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      value={customCantidad}
                      onChange={(e) => setCustomCantidad(Math.max(1, Math.round(Number(e.target.value)) || 1))}
                      className="bg-slate-50 border border-slate-300 rounded-md px-2 py-1.5 text-slate-900"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                    Horas/día
                    <input
                      type="number"
                      min={0}
                      max={24}
                      step={0.1}
                      value={customHoras}
                      onChange={(e) => setCustomHoras(Math.min(24, Math.max(0, Number(e.target.value) || 0)))}
                      className="bg-slate-50 border border-slate-300 rounded-md px-2 py-1.5 text-slate-900"
                    />
                  </label>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={agregarPersonalizado}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0f2942] hover:bg-[#163a5c] text-white cursor-pointer"
                >
                  Añadir al hogar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lista de equipos activos del hogar */}
      <div className="border-t border-slate-200 pt-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Equipos activos en el hogar ({equipos.length})
          </h3>
          {equipos.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeEquipos([])}
              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 py-0.5 rounded-md transition cursor-pointer"
            >
              Vaciar lista
            </button>
          )}
        </div>

        {equipos.length === 0 ? (
          <p className="text-xs text-slate-500 py-5 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
            Agrega equipos desde el catálogo o usa una plantilla rápida para iniciar el cálculo.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {equipos.map((eq) => {
              const mostrarTec = tieneTecnologiaInverter(eq);
              return (
                <div
                  key={eq.uid}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TipoIcon tipo={eq.tipo} nombre={eq.nombre} />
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

                  <div
                    className={`grid gap-2 text-[11px] ${
                      mostrarTec ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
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
                        min={0.001}
                        value={eq.potencia_kw}
                        onChange={(e) =>
                          actualizarEquipo(eq.uid, { potencia_kw: Math.max(0.001, Number(e.target.value) || 0.01) })
                        }
                        className="bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-900"
                      />
                      <span className="text-[10px] font-normal text-slate-500">
                        = {Math.round(eq.potencia_kw * 1000)} W
                      </span>
                    </label>
                    <label className="flex flex-col gap-0.5 text-slate-600 font-medium">
                      Horas/día
                      <input
                        type="number"
                        step={0.1}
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
                      {eq.horas_dia > 0 && eq.horas_dia < 1 && (
                        <span className="text-[10px] font-normal text-slate-500 leading-tight">
                          = {Math.round(eq.horas_dia * 60)} min/día · ≈ {(eq.horas_dia * 7).toFixed(1)} h/sem
                        </span>
                      )}
                    </label>
                    {mostrarTec && (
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
                          <option value="Convencional">Estándar (On/Off)</option>
                          <option value="Inverter">Inverter</option>
                        </select>
                      </label>
                    )}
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
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
