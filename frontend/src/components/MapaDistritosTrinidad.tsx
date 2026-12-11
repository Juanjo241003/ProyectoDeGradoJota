import { useEffect, useState } from 'react';
import { Circle, MapContainer, TileLayer, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, X } from 'lucide-react';
import { api } from '../api';
import type { ResumenDistrito } from '../types';
import sectores from '../data/trinidad_sectores_distritales.json';

interface Props {
  distritoSel: string | null;
  onSelectDistrito: (distrito: string | null) => void;
  medidoresSinDistrito: number;
}

// Escala secuencial (bajo -> alto consumo promedio mensual kWh)
const ESCALA = ['#dbeafe', '#93c5fd', '#3b82f6', '#1d4ed8', '#0f2942'];

function colorPorKwh(kwh: number, min: number, max: number): string {
  if (kwh <= 0) return '#cbd5e1';
  const t = max > min ? (kwh - min) / (max - min) : 0.5;
  return ESCALA[Math.min(ESCALA.length - 1, Math.floor(t * ESCALA.length))];
}

export function MapaDistritosTrinidad({ distritoSel, onSelectDistrito, medidoresSinDistrito }: Props) {
  const [resumen, setResumen] = useState<ResumenDistrito[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getResumenDistrital().then(setResumen).catch(() => setError('No se pudo cargar el resumen distrital.'));
  }, []);

  const conDatos = resumen.filter((r) => r.total_hogares > 0).map((r) => r.promedio_kwh);
  const min = conDatos.length ? Math.min(...conDatos) : 0;
  const max = conDatos.length ? Math.max(...conDatos) : 0;
  const activo = resumen.find((r) => r.nombre === distritoSel) || null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#0f2942]" />
          <h3 className="text-sm font-bold text-slate-900">Distritos Urbanos de Trinidad · Consumo promedio mensual</h3>
        </div>
        <button
          type="button"
          onClick={() => onSelectDistrito(null)}
          disabled={!distritoSel}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
        >
          Ver todos los distritos
        </button>
      </div>

      {error && <p className="text-xs text-red-600 mb-2">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-72 rounded-lg overflow-hidden border border-slate-200 relative z-0">
          <MapContainer
            center={sectores.centro_ciudad as [number, number]}
            zoom={13}
            scrollWheelZoom={false}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {sectores.distritos.map((s) => {
              const r = resumen.find((x) => x.nombre === s.nombre);
              const kwh = r?.promedio_kwh ?? 0;
              const vacio = !r || r.total_hogares === 0;
              const sel = s.nombre === distritoSel;
              return (
                <Circle
                  key={s.nombre}
                  center={[s.lat, s.lng]}
                  radius={s.radio_m}
                  pathOptions={
                    vacio
                      ? { color: '#94a3b8', weight: 1.5, dashArray: '4 4', fillColor: '#ffffff', fillOpacity: 0.6 }
                      : {
                          color: sel ? '#f59e0b' : '#0f2942',
                          weight: sel ? 3 : 1,
                          fillColor: colorPorKwh(kwh, min, max),
                          fillOpacity: 0.7,
                        }
                  }
                  eventHandlers={{ click: () => !vacio && onSelectDistrito(sel ? null : s.nombre) }}
                >
                  <Tooltip sticky>
                    <div className="text-xs">
                      <strong>{s.nombre}</strong> · {s.sector}
                      <br />
                      {vacio ? 'Sin muestras aún (0)' : `${r.total_hogares} hogares · ${kwh.toFixed(1)} kWh/mes prom.`}
                      <br />
                      <span className="text-slate-500">OTBs: {s.otbs.slice(0, 6).join(', ')}{s.otbs.length > 6 ? '…' : ''}</span>
                    </div>
                  </Tooltip>
                </Circle>
              );
            })}
          </MapContainer>
        </div>

        <div className="border border-slate-200 rounded-lg p-3 text-xs space-y-2 bg-slate-50">
          {activo ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#0f2942]">{activo.nombre}</span>
                <button type="button" onClick={() => onSelectDistrito(null)} aria-label="Cerrar detalle del distrito">
                  <X className="w-4 h-4 text-slate-500" />
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-1">
                <dt className="text-slate-500">Hogares</dt>
                <dd className="text-right font-semibold">{activo.total_hogares}</dd>
                <dt className="text-slate-500">Promedio mensual</dt>
                <dd className="text-right font-semibold">{activo.promedio_kwh.toFixed(1)} kWh</dd>
                <dt className="text-slate-500">Factura promedio</dt>
                <dd className="text-right font-semibold">Bs. {activo.promedio_bs.toFixed(2)}</dd>
                <dt className="text-slate-500">Máximo mensual</dt>
                <dd className="text-right font-semibold">{activo.max_kwh.toFixed(1)} kWh</dd>
                <dt className="text-slate-500">Facturas &gt; 200 kWh</dt>
                <dd className="text-right font-semibold">{activo.porcentaje_salto_bloque.toFixed(1)} %</dd>
              </dl>
              <p className="text-slate-500 leading-snug">
                <span className="font-semibold text-slate-600">OTBs de referencia:</span> {activo.otbs_referencia.join(', ')}
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-slate-700">Haz clic en un sector para ver sus métricas y filtrar la lista de medidores.</p>
              <ul className="space-y-1">
                {resumen.map((r) => {
                  const vacio = r.total_hogares === 0;
                  return (
                    <li key={r.nombre}>
                      <button
                        type="button"
                        onClick={() => onSelectDistrito(r.nombre)}
                        disabled={vacio}
                        className="w-full flex items-center justify-between gap-2 hover:bg-white rounded px-1 py-0.5 disabled:hover:bg-transparent disabled:cursor-default"
                      >
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`inline-block w-3 h-3 rounded-full border ${vacio ? 'border-dashed border-slate-400 bg-white' : 'border-slate-400'}`}
                            style={vacio ? undefined : { background: colorPorKwh(r.promedio_kwh, min, max) }}
                          />
                          {r.nombre}
                        </span>
                        <span className="text-slate-500">
                          {vacio ? 'Sin muestras aún (0)' : `${r.total_hogares} hog. · ${r.promedio_kwh.toFixed(0)} kWh`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {medidoresSinDistrito > 0 && (
                <p className="text-slate-500">{medidoresSinDistrito} registros fuera de la muestra válida (sin distrito; no se muestran en el mapa).</p>
              )}
            </>
          )}
        </div>
      </div>

      <p className="mt-2 text-[11px] text-slate-500">
        Zonificación sectorial esquemática por Distritos Urbanos (GAMT). Datos agregados para resguardo de privacidad.
      </p>
    </div>
  );
}
