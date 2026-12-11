import { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, TileLayer, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Landmark, Maximize2, MapPin, X } from 'lucide-react';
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

type Modo = 'distrito' | 'calor';

const limites = (puntos: number[][]) => L.latLngBounds(puntos as [number, number][]);
const VISTA_COMPLETA = limites(sectores.distritos.flatMap((s) => s.poligono));
const sinAnimacion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function etiqueta(texto: string): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<span style="font:600 10px/1 system-ui,sans-serif;color:#0f172a;background:rgba(255,255,255,.8);padding:2px 4px;border-radius:4px;white-space:nowrap">${texto}</span>`,
    iconSize: [44, 16],
    iconAnchor: [22, 8],
  });
}

export function MapaDistritosTrinidad({ distritoSel, onSelectDistrito, medidoresSinDistrito }: Props) {
  const [resumen, setResumen] = useState<ResumenDistrito[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [modo, setModo] = useState<Modo>('distrito');
  const [hover, setHover] = useState<string | null>(null);
  const [verHitos, setVerHitos] = useState(false);
  const [mapa, setMapa] = useState<L.Map | null>(null);

  const volarA = (bounds: L.LatLngBounds) =>
    mapa?.flyToBounds(bounds, { padding: [24, 24], duration: 0.8, animate: !sinAnimacion() });

  // Clic en el mapa o en la lista lateral cambian distritoSel: el mapa se acerca a sus límites o vuelve al total
  useEffect(() => {
    const s = sectores.distritos.find((d) => d.nombre === distritoSel);
    volarA(s ? limites(s.poligono) : VISTA_COMPLETA);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distritoSel, mapa]);

  useEffect(() => {
    api.getResumenDistrital().then(setResumen).catch(() => setError('No se pudo cargar el resumen distrital.'));
  }, []);

  const conDatos = resumen.filter((r) => r.total_hogares > 0).map((r) => r.promedio_kwh);
  const min = conDatos.length ? Math.min(...conDatos) : 0;
  const max = conDatos.length ? Math.max(...conDatos) : 0;
  const activo = resumen.find((r) => r.nombre === distritoSel) || null;
  const colorDistrito = Object.fromEntries(sectores.distritos.map((s) => [s.nombre, s.color]));
  const hitosDe = (nombre: string) => sectores.hitos.filter((h) => h.distrito === nombre).map((h) => h.nombre);
  const relleno = (nombre: string, kwh: number) => (modo === 'distrito' ? colorDistrito[nombre] : colorPorKwh(kwh, min, max));

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#0f2942]" />
          <h3 className="text-sm font-bold text-slate-900">Distritos Urbanos de Trinidad · Consumo promedio mensual</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Modo de color del mapa" className="flex rounded-lg border border-slate-300 overflow-hidden text-xs font-semibold">
            {([['distrito', 'Colores por Distrito'], ['calor', 'Mapa de Calor (kWh)']] as const).map(([m, texto]) => (
              <button
                key={m}
                type="button"
                aria-pressed={modo === m}
                onClick={() => setModo(m)}
                className={`px-2.5 py-1.5 ${modo === m ? 'bg-[#0f2942] text-white' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                {texto}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={verHitos}
            onClick={() => setVerHitos((v) => !v)}
            className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border ${verHitos ? 'border-[#0f2942] bg-[#0f2942] text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-100'}`}
          >
            <Landmark className="w-3.5 h-3.5" /> Hitos urbanos
          </button>
          <button
            type="button"
            onClick={() => volarA(VISTA_COMPLETA)}
            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Vista completa
          </button>
          <button
            type="button"
            onClick={() => onSelectDistrito(null)}
            disabled={!distritoSel}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            Ver todos los distritos
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-red-600 mb-2">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 h-72 rounded-lg overflow-hidden border border-slate-200 relative z-0">
          <MapContainer
            ref={setMapa}
            bounds={VISTA_COMPLETA}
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
              const realce = sel || hover === s.nombre;
              const borde = modo === 'distrito' ? s.color : '#0f2942';
              return (
                <Polygon
                  key={s.nombre}
                  positions={s.poligono as [number, number][]}
                  pathOptions={
                    vacio
                      ? { color: '#94a3b8', weight: 2, dashArray: '4 4', fillColor: '#ffffff', fillOpacity: 0.6 }
                      : {
                          color: sel ? '#f59e0b' : borde,
                          weight: sel ? 3 : 2,
                          dashArray: '', // Leaflet fusiona estilos: hay que borrar el punteado del estado "sin datos"
                          fillColor: relleno(s.nombre, kwh),
                          fillOpacity: realce ? 0.62 : 0.38,
                        }
                  }
                  eventHandlers={{
                    click: () => !vacio && onSelectDistrito(sel ? null : s.nombre),
                    mouseover: () => setHover(s.nombre),
                    mouseout: () => setHover((h) => (h === s.nombre ? null : h)),
                  }}
                >
                  <Tooltip sticky>
                    <div className="text-xs leading-snug w-60 whitespace-normal">
                      <strong style={{ color: s.color }}>{s.nombre}</strong> · {s.sector}
                      {hitosDe(s.nombre).length > 0 && (
                        <div className="text-slate-600">Hitos: {hitosDe(s.nombre).join(', ')}</div>
                      )}
                      <div className="text-slate-500">OTBs: {s.otbs.slice(0, 5).join(', ')}{s.otbs.length > 5 ? '…' : ''}</div>
                      {vacio ? (
                        <div>Sin muestras aún (0)</div>
                      ) : (
                        <div className="font-semibold">
                          {r.total_hogares} hogares · {kwh.toFixed(1)} kWh/mes · Bs. {r.promedio_bs.toFixed(2)}/mes
                        </div>
                      )}
                    </div>
                  </Tooltip>
                </Polygon>
              );
            })}
            {sectores.distritos.map((s) => (
              <Marker
                key={`et-${s.nombre}`}
                position={s.etiqueta as [number, number]}
                icon={etiqueta(`${s.nombre.replace('Distrito ', 'D')} (${resumen.find((x) => x.nombre === s.nombre)?.total_hogares ?? 0})`)}
                interactive={false}
                keyboard={false}
              />
            ))}
            {verHitos &&
              sectores.hitos.map((h) => (
                <CircleMarker
                  key={h.nombre}
                  center={h.pos as [number, number]}
                  radius={5}
                  pathOptions={{ color: '#0f172a', weight: 2, fillColor: '#ffffff', fillOpacity: 1 }}
                >
                  <Tooltip direction="top" offset={[0, -6]}>
                    <span className="text-xs font-semibold">
                      {h.nombre}
                      {h.distrito ? ` (${h.distrito.replace('Distrito ', 'D')})` : ''}
                    </span>
                  </Tooltip>
                </CircleMarker>
              ))}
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
                            style={vacio ? undefined : { background: relleno(r.nombre, r.promedio_kwh) }}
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

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
        {modo === 'distrito' ? (
          sectores.distritos.map((s) => (
            <span key={s.nombre} className="flex items-center gap-1">
              <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />
              {s.nombre.replace('Distrito ', 'D')}
            </span>
          ))
        ) : (
          <span className="flex items-center gap-1">
            {min.toFixed(0)} kWh
            {ESCALA.map((c) => (
              <span key={c} className="inline-block w-4 h-2.5" style={{ background: c }} />
            ))}
            {max.toFixed(0)} kWh (promedio mensual)
          </span>
        )}
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        Delimitación sectorial referencial trazada sobre ejes viales OSM y agrupación de OTBs GAMT. Datos agregados por distrito para resguardo de privacidad.
      </p>
    </div>
  );
}
