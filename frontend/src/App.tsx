import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  Database,
  Gauge,
  LayoutDashboard,
  Receipt,
  Settings,
  Sliders,
  Thermometer,
  Zap,
} from 'lucide-react';
import { api } from './api';
import type {
  EquipoCatalogo,
  EquipoUsuario,
  EscenarioClimatico,
  HogarHistoricoResponse,
  HogarMedidorResumen,
  MedidorEndeHistoricoResponse,
  MedidorEndeResumen,
  SimulacionResponse,
  ValidacionMapeResponse,
} from './types';
import { PanelInventario } from './components/PanelInventario';
import { PanelEscenarios } from './components/PanelEscenarios';
import { PanelEconomico } from './components/PanelEconomico';
import { ModalAdminTarifas } from './components/ModalAdminTarifas';
import { DashboardEnde } from './components/DashboardEnde';
import { SimuladorDiarioEnde } from './components/SimuladorDiarioEnde';
import { DatosValidacionView } from './components/DatosValidacionView';

const INVENTARIO_INICIAL: EquipoUsuario[] = [
  {
    uid: 'init-ac',
    nombre: 'A/C Split 12.000 BTU (Convencional)',
    tipo: 'aire_acondicionado',
    cantidad: 1,
    potencia_kw: 1.15,
    tecnologia: 'Convencional',
    horas_dia: 10,
    temp_setpoint: 24,
  },
  {
    uid: 'init-ref',
    nombre: 'Heladera Domiciliaria Inverter',
    tipo: 'refrigeracion',
    cantidad: 1,
    potencia_kw: 0.14,
    tecnologia: 'Inverter',
    horas_dia: 24,
    temp_setpoint: 4,
  },
  {
    uid: 'init-base',
    nombre: 'Iluminación LED, TV, Routers y Electrónica',
    tipo: 'base',
    cantidad: 1,
    potencia_kw: 0.18,
    tecnologia: 'Convencional',
    horas_dia: 12,
    temp_setpoint: 24,
  },
];

type SeccionNav = 'dashboard' | 'diario' | 'electrodomesticos' | 'datos';

export function App() {
  const [seccion, setSeccion] = useState<SeccionNav>('dashboard');
  const [adminOpen, setAdminOpen] = useState(false);
  const [tarifaRefreshKey, setTarifaRefreshKey] = useState(0);

  // Estado compartido: Clima Trinidad
  const [escenarios, setEscenarios] = useState<EscenarioClimatico[]>([]);
  const [errorBackend, setErrorBackend] = useState<string | null>(null);

  // Estado compartido: Dashboard ENDE + Simulador Diario (30 medidores)
  const [medidoresEnde, setMedidoresEnde] = useState<MedidorEndeResumen[]>([]);
  const [codigoMedidorSel, setCodigoMedidorSel] = useState<string>('');
  const [historicoEnde, setHistoricoEnde] = useState<MedidorEndeHistoricoResponse | null>(null);
  const [periodoEndeSel, setPeriodoEndeSel] = useState<string>('');
  const [cargandoEnde, setCargandoEnde] = useState(false);

  // Estado: Simulador por Electrodomésticos (intacto)
  const [catalogo, setCatalogo] = useState<EquipoCatalogo[]>([]);
  const [hogares, setHogares] = useState<HogarMedidorResumen[]>([]);
  const [medidorSeleccionado, setMedidorSeleccionado] = useState<string>('');
  const [historicoMedidor, setHistoricoMedidor] = useState<HogarHistoricoResponse | null>(null);
  const [cargandoMedidor, setCargandoMedidor] = useState(false);
  const [equipos, setEquipos] = useState<EquipoUsuario[]>(INVENTARIO_INICIAL);
  const [tarifaDignidad, setTarifaDignidad] = useState(false);

  const [mesSeleccionado, setMesSeleccionado] = useState<number | null>(1);
  const [temperatura, setTemperatura] = useState<number>(27.7);
  const [humedad, setHumedad] = useState<number>(79.3);
  const [diasMes, setDiasMes] = useState<number>(30);

  const [simulacion, setSimulacion] = useState<SimulacionResponse | null>(null);
  const [simFrio, setSimFrio] = useState<SimulacionResponse | null>(null);
  const [simCalor, setSimCalor] = useState<SimulacionResponse | null>(null);
  const [cargandoSim, setCargandoSim] = useState(false);

  // Estado: Tribunal View
  const [validacion, setValidacion] = useState<ValidacionMapeResponse | null>(null);
  const [cargandoVal, setCargandoVal] = useState(false);

  useEffect(() => {
    Promise.all([
      api.getEscenarios(),
      api.getCatalogoEquipos(),
      api.getHogares(),
      api.getMedidoresEnde(),
    ])
      .then(([escs, cat, hogs, medsEnde]) => {
        setEscenarios(escs);
        setCatalogo(cat);
        setHogares(hogs);
        setMedidoresEnde(medsEnde);
        if (medsEnde.length > 0) {
          setCodigoMedidorSel(medsEnde[0].codigo_consumidor);
        }
        const ene = escs.find((e) => e.mes_numero === 1) || escs[0];
        if (ene) {
          setMesSeleccionado(ene.mes_numero);
          setTemperatura(ene.temp_media);
          setHumedad(ene.humedad_relativa_prom);
        }
        setErrorBackend(null);
      })
      .catch((err) => {
        setErrorBackend(`No se pudo conectar con FastAPI (${String(err)})`);
      });
  }, []);

  // Cargar histórico de los 30 medidores al cambiar codigoMedidorSel
  useEffect(() => {
    if (!codigoMedidorSel) return;
    setCargandoEnde(true);
    api
      .getHistoricoMedidorEnde(codigoMedidorSel)
      .then((res) => {
        setHistoricoEnde(res);
        if (res.registros.length > 0) {
          const pdfReg = res.registros.find((r) => r.origen === 'Factura PDF');
          const inicial = pdfReg || res.registros[res.registros.length - 1];
          setPeriodoEndeSel(inicial.periodo);
        } else {
          setPeriodoEndeSel('');
        }
      })
      .catch((err) => setErrorBackend(`Error cargando medidor ${codigoMedidorSel}: ${String(err)}`))
      .finally(() => setCargandoEnde(false));
  }, [codigoMedidorSel]);

  const registroEndeActivo =
    historicoEnde?.registros.find((r) => r.periodo === periodoEndeSel) ||
    historicoEnde?.registros[0] ||
    null;

  const handleSeleccionarMedidor = useCallback(async (codigo: string) => {
    setMedidorSeleccionado(codigo);
    if (!codigo) {
      setHistoricoMedidor(null);
      setEquipos([]);
      return;
    }
    setCargandoMedidor(true);
    try {
      const hist = await api.getHistoricoHogar(codigo);
      setHistoricoMedidor(hist);
      setEquipos(
        hist.equipos.map((eq, idx) => ({
          ...eq,
          uid: `${codigo}-${idx}-${Date.now()}`,
        }))
      );
      setErrorBackend(null);
    } catch (err) {
      setErrorBackend(`Error al cargar medidor ${codigo}: ${String(err)}`);
    } finally {
      setCargandoMedidor(false);
    }
  }, []);

  const ejecutarTodasSimulaciones = useCallback(async () => {
    if (equipos.length === 0) return;
    setCargandoSim(true);
    const eqPayload = equipos.map(({ uid: _uid, ...rest }) => rest);
    try {
      const [actual, frio, calor] = await Promise.all([
        api.ejecutarSimulacion({
          temperatura_celsius: temperatura,
          humedad_relativa: humedad,
          dias_mes: diasMes,
          aplicar_tarifa_dignidad: tarifaDignidad,
          equipos: eqPayload,
        }),
        api.ejecutarSimulacion({
          temperatura_celsius: 23.4,
          humedad_relativa: 75,
          dias_mes: 30,
          aplicar_tarifa_dignidad: tarifaDignidad,
          equipos: eqPayload,
        }),
        api.ejecutarSimulacion({
          temperatura_celsius: 30.0,
          humedad_relativa: 72.4,
          dias_mes: 30,
          aplicar_tarifa_dignidad: tarifaDignidad,
          equipos: eqPayload,
        }),
      ]);
      setSimulacion(actual);
      setSimFrio(frio);
      setSimCalor(calor);
      setErrorBackend(null);
    } catch (err) {
      setErrorBackend(`Error al simular: ${String(err)}`);
    } finally {
      setCargandoSim(false);
    }
  }, [equipos, temperatura, humedad, diasMes, tarifaDignidad]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void ejecutarTodasSimulaciones();
    }, 180);
    return () => clearTimeout(timer);
  }, [ejecutarTodasSimulaciones]);

  const cargarValidacion = useCallback(() => {
    setCargandoVal(true);
    api
      .getValidacionMape()
      .then((res) => {
        setValidacion(res);
        setErrorBackend(null);
      })
      .catch((err) => setErrorBackend(String(err)))
      .finally(() => setCargandoVal(false));
  }, []);

  const navItems: Array<{ id: SeccionNav; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard ENDE', icon: LayoutDashboard },
    { id: 'diario', label: 'Simulador Diario (30 Días)', icon: CalendarClock },
    { id: 'electrodomesticos', label: 'Por Electrodomésticos', icon: Sliders },
    { id: 'datos', label: 'Datos y Validación', icon: Database },
  ];

  const titulosSeccion: Record<SeccionNav, string> = {
    dashboard: 'Dashboard Ejecutivo · Histórico ENDE DELBENI (30 Medidores)',
    diario: 'Simulador Diario (30 Días) · Proyección Térmica Rothfusz',
    electrodomesticos: 'Simulador Termodinámico por Electrodomésticos',
    datos: 'Datos, Exportación CSV, Tribunal View y Tarifas',
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col lg:flex-row">
      {/* Barra lateral fija izquierda (#0f2942) */}
      <aside className="bg-[#0f2942] text-white lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 flex flex-col justify-between z-30 shrink-0 shadow-xl">
        <div>
          <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-400/20 border border-sky-300/30">
              <Zap className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-tight text-white">Simulador Trinidad</h1>
              <p className="text-[11px] text-sky-200/80">ENDE DELBENI · AETN 666/2023</p>
            </div>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1.5 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = seccion === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSeccion(item.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-[#0f2942] shadow-sm'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => setAdminOpen(true)}
            className="w-full px-3 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-slate-100 flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <Settings className="w-4 h-4 text-sky-300" /> Configurar Tarifas
          </button>
          <p className="text-[10px] text-sky-200/70 text-center">
            Rothfusz (NOAA) · Ingeniería de Sistemas UABJB
          </p>
        </div>
      </aside>

      {/* Área principal de contenido */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Encabezado limpio superior */}
        <header className="bg-white border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0f2942]">{titulosSeccion[seccion]}</h2>
            <p className="text-xs text-slate-500">
              Trinidad, Beni · Pliego Tarifario Domiciliario AETN N° 666/2023
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSeccion('datos');
                if (!validacion) cargarValidacion();
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#0f2942]" /> Tribunal View
            </button>
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0f2942] hover:bg-[#163a5c] text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" /> Tarifas
            </button>
          </div>
        </header>

        {errorBackend && (
          <div className="px-5 pt-4">
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorBackend}</span>
            </div>
          </div>
        )}

        <main className="p-5 flex-1 max-w-[1440px] w-full mx-auto">
          {seccion === 'dashboard' && (
            <DashboardEnde
              medidores={medidoresEnde}
              codigoSel={codigoMedidorSel}
              onSelectCodigo={setCodigoMedidorSel}
              historico={historicoEnde}
              periodoSel={periodoEndeSel}
              onSelectPeriodo={setPeriodoEndeSel}
              escenarios={escenarios}
              cargando={cargandoEnde}
            />
          )}

          {seccion === 'diario' && (
            <SimuladorDiarioEnde
              medidor={historicoEnde?.medidor || null}
              registroBase={registroEndeActivo}
              escenarios={escenarios}
              refreshKey={tarifaRefreshKey}
            />
          )}

          {seccion === 'electrodomesticos' && (
            <div className="space-y-5">
              {/* Fila 1: 4 Tarjetas KPI arriba */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                    <span>Factura Mensual Estimada</span>
                    <Receipt className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-emerald-700 mt-2">
                    Bs. {simulacion ? simulacion.facturacion.total_factura_bs.toFixed(2) : '—'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Incluye alumbrado (13.82%) y aseo urbano
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                    <span>Consumo Total</span>
                    <Zap className="w-4 h-4 text-sky-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-slate-900 mt-2">
                    {simulacion ? simulacion.consumo_total_kwh : '—'}{' '}
                    <span className="text-sm font-semibold text-sky-700">kWh/mes</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {equipos.length} {equipos.length === 1 ? 'equipo activo' : 'equipos activos'} ({diasMes} días)
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                    <span>Bloque Tarifario Alcanzado</span>
                    <Gauge className="w-4 h-4 text-[#0f2942]" />
                  </div>
                  <div className="mt-2">
                    <span
                      className={`inline-block text-xs font-bold px-2.5 py-1 rounded-full border ${
                        !simulacion
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : simulacion.consumo_total_kwh > 500
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : simulacion.facturacion.advertencia_salto_bloque
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {simulacion ? simulacion.facturacion.bloque_alcanzado : '—'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-2 truncate">
                    {simulacion?.facturacion.advertencia_salto_bloque || 'Rango estable sin salto crítico'}
                  </p>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
                    <span>Sensación Térmica</span>
                    <Thermometer className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-3xl font-extrabold text-amber-700 mt-2">
                    {simulacion ? `${simulacion.clima_evaluado.sensacion_termica_c.toFixed(1)} °C` : '—'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Rothfusz NOAA · {simulacion?.clima_evaluado.nivel_riesgo || '—'}
                  </p>
                </div>
              </div>

              {/* Fila 2: 2 Columnas amplias (Configuración) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                <PanelInventario
                  catalogo={catalogo}
                  equipos={equipos}
                  onChangeEquipos={setEquipos}
                  tarifaDignidad={tarifaDignidad}
                  onToggleTarifaDignidad={setTarifaDignidad}
                  hogares={hogares}
                  medidorSeleccionado={medidorSeleccionado}
                  historicoMedidor={historicoMedidor}
                  cargandoMedidor={cargandoMedidor}
                  onSelectMedidor={handleSeleccionarMedidor}
                />
                <PanelEscenarios
                  escenarios={escenarios}
                  mesSeleccionado={mesSeleccionado}
                  temperatura={temperatura}
                  humedad={humedad}
                  diasMes={diasMes}
                  simulacion={simulacion}
                  cargando={cargandoSim}
                  onSelectMes={(esc) => {
                    setMesSeleccionado(esc.mes_numero);
                    setTemperatura(esc.temp_media);
                    setHumedad(esc.humedad_relativa_prom);
                  }}
                  onChangeTemperatura={(t) => {
                    setMesSeleccionado(null);
                    setTemperatura(t);
                  }}
                  onChangeHumedad={(h) => {
                    setMesSeleccionado(null);
                    setHumedad(h);
                  }}
                  onChangeDias={setDiasMes}
                />
              </div>

              {/* Fila 3: 2 Columnas amplias (Gráficos y Factura) */}
              <PanelEconomico simulacion={simulacion} simFrio={simFrio} simCalor={simCalor} />
            </div>
          )}

          {seccion === 'datos' && (
            <DatosValidacionView
              medidores={medidoresEnde}
              historico={historicoEnde}
              validacion={validacion}
              cargandoVal={cargandoVal}
              onRecargarVal={cargarValidacion}
              onOpenTarifas={() => setAdminOpen(true)}
            />
          )}
        </main>
      </div>

      <ModalAdminTarifas
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        onSaved={() => {
          setTarifaRefreshKey((k) => k + 1);
          void ejecutarTodasSimulaciones();
          if (validacion) cargarValidacion();
        }}
      />
    </div>
  );
}

export default App;
