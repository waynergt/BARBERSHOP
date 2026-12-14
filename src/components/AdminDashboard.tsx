import { useCallback, useEffect, useRef, useState } from 'react';
import {
  obtenerCitas, obtenerCitasCambiadas, obtenerCitasDeTelefono, cancelarCita, sincronizarAgenda, bloqueDeCita, marcarAsistencia, confirmarCita,
  estadoDeCita, venceEn, type Cita,
} from '../services/citas';
import { obtenerBloqueados, bloquearNumero, type NumeroBloqueado } from '../services/bloqueados';
import { leerCachePanel, guardarCachePanel, agendaRevisadaHoy, marcarAgendaRevisada } from '../services/cachePanel';
import NumerosBloqueados from './admin/NumerosBloqueados';
import NuevaCita from './admin/NuevaCita';
import FondoBarberia from './FondoBarberia';
import DiasLibres from './admin/DiasLibres';
import HorariosEspeciales from './admin/HorariosEspeciales';
import DestacadosAdmin from './admin/DestacadosAdmin';
import Resumen from './admin/Resumen';
import InstalarApp from './admin/InstalarApp';
import { toast } from 'sonner';
import logoImg from '../assets/logo.webp';
import EstadoBarberia from './EstadoBarberia';
import { NOMBRE_BARBERO, TIEMPO_PARA_CONFIRMAR, textoMinutos } from '../data/negocio';
import { VERSION, FECHA_VERSION, CREDITOS, enlaceCreditos } from '../data/version';
import { fechaLocal, sumarDias, formatearFechaLarga, aTextoBonito, type Bloque } from '../utils/horarios';
import { formatearPrecio, formatearDuracion } from '../data/servicios';

// AHORRO DE LECTURAS (plan gratis de Firebase: 50,000 al día, cada cita descargada = 1 lectura)
//  - El panel guarda las citas en el dispositivo y al abrir solo pide las nuevas o cambiadas.
//  - Solo se miran los últimos días; el historial de un cliente se trae al buscar su número.
//  - Cada pocos días se vuelve a descargar todo, por si algo se quedó sin actualizar.
const DIAS_HISTORIAL = 30;
const DIAS_ENTRE_DESCARGAS_COMPLETAS = 3;

/** La marca de tiempo más reciente (creación o último cambio): desde ahí se pide solo lo que cambió. */
const marcaMasNueva = (lista: Cita[], anterior?: Cita['creadoEn']) =>
  lista.reduce<Cita['creadoEn']>((m, c) => {
    for (const t of [c.creadoEn, c.actualizadoEn]) if (t && (!m || t.toMillis() > m.toMillis())) m = t;
    return m;
  }, anterior);

/** Junta citas por id (las de `nuevas` reemplazan a las anteriores). */
const juntar = (antes: Cita[], nuevas: Cita[]) => {
  const ids = new Set(nuevas.map(c => c.id));
  return ordenarCitas([...antes.filter(c => !ids.has(c.id)), ...nuevas]);
};

// ---------------------------------------------------------------------
// Ayudantes
// ---------------------------------------------------------------------
const inicioDe = (c: Cita) => bloqueDeCita(c).inicio;
const finDe = (c: Cita) => bloqueDeCita(c).fin;
/** Ocupa su hora: confirmada o pendiente que aún no vence (no cancelada ni vencida) */
const activa = (c: Cita) => ['confirmada', 'pendiente'].includes(estadoDeCita(c));
const esCancelada = (c: Cita) => c.estado === 'cancelada';
const esBloqueo = (c: Cita) => c.tipo === 'bloqueo';
/** Cita de cliente que cuenta para ganancias (confirmada, no bloqueo, no marcada como "no vino") */
const cuenta = (c: Cita) => estadoDeCita(c) === 'confirmada' && !esBloqueo(c) && c.asistio !== false;
const sumaPrecios = (lista: Cita[]) => lista.reduce((t, c) => t + (c.precio ?? 0), 0);
const horaBonita = (c: Cita) => aTextoBonito(inicioDe(c));

const ordenarCitas = (lista: Cita[]) => [...lista].sort((a, b) =>
  a.fecha !== b.fecha ? a.fecha.localeCompare(b.fecha) : inicioDe(a) - inicioDe(b));

const cuandoTexto = (fecha: string, hoy: string) =>
  fecha === hoy ? 'hoy' : fecha === sumarDias(hoy, 1) ? 'mañana' : `el ${formatearFechaLarga(fecha).toLowerCase()}`;

const urlWhatsApp = (telefono: string | undefined, mensaje: string) =>
  `https://api.whatsapp.com/send?phone=502${telefono ?? ''}&text=${encodeURIComponent(mensaje)}`;

const mensajeRecordatorio = (c: Cita, hoy: string) =>
  `Hola ${c.clienteNombre} 👋, te saludamos de JBarber Shop. ` +
  `Te recordamos tu cita${c.servicioNombre ? ` de *${c.servicioNombre}*` : ''} ${cuandoTexto(c.fecha, hoy)} a las *${horaBonita(c)}*. ` +
  `¡Te esperamos! 💈`;

const mensajeCancelacion = (c: Cita, hoy: string) =>
  `Hola ${c.clienteNombre}, te saludamos de JBarber Shop. Lamentablemente tenemos que cancelar tu cita ` +
  `${cuandoTexto(c.fecha, hoy)} a las ${horaBonita(c)}. ` +
  `¿Te gustaría reprogramarla para otro día? ¡Mil disculpas por el inconveniente! 💈`;

const mensajeConfirmacion = (c: Cita, hoy: string) =>
  `Hola ${c.clienteNombre} 👋, recibimos tu mensaje. Tu cita${c.servicioNombre ? ` de *${c.servicioNombre}*` : ''} ` +
  `${cuandoTexto(c.fecha, hoy)} a las *${horaBonita(c)}* quedó *confirmada* ✅${c.codigo ? ` (#${c.codigo})` : ''}. ¡Te esperamos! 💈`;

const saludo = (h: number) => h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';

const enCuanto = (min: number) => min <= 0 ? 'ahora' : `en ${formatearDuracion(min)}`;

// ---------------------------------------------------------------------
// Íconos
// ---------------------------------------------------------------------
const svg = { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const IconoWhatsApp = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /></svg>;
const IconoTelefono = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" /></svg>;
const IconoX = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>;
const IconoRecargar = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></svg>;
const IconoSalir = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></svg>;
const IconoChevron = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><path d="m6 9 6 6 6-6" /></svg>;
const IconoMas = ({ className = 'w-6 h-6' }) => <svg {...svg} className={className}><path d="M12 5v14" /><path d="M5 12h14" /></svg>;
const IconoCandado = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
const IconoBuscar = ({ className = 'w-4 h-4' }) => <svg {...svg} className={className}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;

const Tarjeta = ({ valor, etiqueta, detalle, color = 'text-white', i }: { valor: React.ReactNode; etiqueta: string; detalle?: string; color?: string; i: number }) => (
  <div className="entrar tarjeta-vidrio rounded-2xl p-4" style={{ '--i': i } as React.CSSProperties}>
    <span className={`block text-2xl font-black leading-none ${color}`}>{valor}</span>
    <span className="block text-[10px] text-zinc-400 uppercase tracking-[0.15em] font-bold mt-2">{etiqueta}</span>
    {detalle && <span className="block text-[11px] text-zinc-500 mt-0.5">{detalle}</span>}
  </div>
);

// ---------------------------------------------------------------------

export default function AdminDashboard({ onLogout }: { onLogout?: () => void }) {
  const [citas, setCitas] = useState<Cita[]>([]);
  const [loading, setLoading] = useState(true);
  const [historialCompleto, setHistorialCompleto] = useState(false);
  const [sinPermiso, setSinPermiso] = useState(false);
  const [citaParaCancelar, setCitaParaCancelar] = useState<Cita | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [motivoCancelacion, setMotivoCancelacion] = useState('');
  const [fechasExpandidas, setFechasExpandidas] = useState<Record<string, boolean>>({});
  const [busqueda, setBusqueda] = useState('');
  const [mostrarHistorial, setMostrarHistorial] = useState(false);
  const [ahora, setAhora] = useState(() => new Date());
  const [pestana, setPestana] = useState<'agenda' | 'resumen' | 'ajustes'>('agenda');
  const [nuevaCita, setNuevaCita] = useState(false);
  const [versionDias, setVersionDias] = useState(0);
  const [bloquearTambien, setBloquearTambien] = useState(false);
  const [numerosBloqueados, setNumerosBloqueados] = useState<NumeroBloqueado[] | null>(null);
  const ultimaCarga = useRef(0);
  const marca = useRef<Cita['creadoEn']>(undefined);
  const descargaCompleta = useRef(0);
  const telefonosBuscados = useRef(new Set<string>());

  const cargarBloqueados = useCallback(() => {
    obtenerBloqueados().then(setNumerosBloqueados).catch(() => setNumerosBloqueados([]));
  }, []);
  useEffect(() => { cargarBloqueados(); }, [cargarBloqueados]);

  // El reloj del panel avanza cada minuto (para "en 25 min", "en la silla", etc.)
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Mantiene al día la agenda pública (horas ocupadas) a partir de las citas reales.
  // Una vez al día por dispositivo basta: reservar, confirmar y cancelar ya la actualizan solos.
  const revisarAgenda = (data: Cita[], hoy: string) => {
    if (agendaRevisadaHoy(hoy)) return;
    marcarAgendaRevisada(hoy);
    sincronizarAgenda(data, hoy).catch(e => console.error("No se pudo sincronizar la agenda", e));
  };

  const cargarCitas = useCallback(async (todo = historialCompleto) => {
    ultimaCarga.current = Date.now();
    const hoy = fechaLocal();
    const desde = sumarDias(hoy, -DIAS_HISTORIAL);
    const cache = todo ? null : leerCachePanel();
    const usarCache = !!cache && Date.now() - cache.completa < DIAS_ENTRE_DESCARGAS_COMPLETAS * 86_400_000;
    // Con copia guardada se muestran al instante y luego se pide solo lo que cambió
    if (usarCache) { setCitas(ordenarCitas(cache.citas)); setLoading(false); }
    else setLoading(true);
    try {
      let data: Cita[];
      if (usarCache) {
        const cambios = await obtenerCitasCambiadas(cache.marca);
        data = juntar(cache.citas.filter(c => c.fecha >= desde), cambios);
        marca.current = marcaMasNueva(cambios, cache.marca);
        descargaCompleta.current = cache.completa;
      } else {
        data = ordenarCitas(await obtenerCitas(todo ? undefined : desde));
        marca.current = marcaMasNueva(data);
        descargaCompleta.current = Date.now();
      }
      setCitas(prev => juntar(prev.filter(c => c.fecha < desde), data)); // conserva historial de clientes ya buscados
      setSinPermiso(false);
      setAhora(new Date());
      revisarAgenda(data, hoy);
    } catch (e) {
      if ((e as { code?: string }).code === 'permission-denied') setSinPermiso(true);
      else toast.error("Error al cargar la lista");
    } finally {
      setLoading(false);
    }
  }, [historialCompleto]);

  useEffect(() => { cargarCitas(); }, [cargarCitas]);

  // Trae SOLO las citas nuevas o cambiadas desde la última vez (pocas lecturas), en vez de todas otra vez
  const traerNuevas = useCallback(async () => {
    if (!marca.current) return cargarCitas();
    ultimaCarga.current = Date.now();
    setLoading(true);
    try {
      const cambios = await obtenerCitasCambiadas(marca.current);
      if (cambios.length) setCitas(prev => juntar(prev, cambios));
      marca.current = marcaMasNueva(cambios, marca.current);
      setAhora(new Date());
    } catch (e) {
      console.error("No se pudieron traer las citas nuevas", e);
      toast.error("No se pudo actualizar la lista");
    } finally {
      setLoading(false);
    }
  }, [cargarCitas]);

  // Guarda la copia en el dispositivo cada vez que cambia la lista
  useEffect(() => {
    if (loading || !marca.current) return;
    guardarCachePanel(sumarDias(fechaLocal(), -DIAS_HISTORIAL), marca.current, descargaCompleta.current, citas);
  }, [citas, loading]);

  // Al volver al panel (ej. desde WhatsApp) se actualiza solo, para ver las reservas nuevas
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible' && Date.now() - ultimaCarga.current > 30_000) traerNuevas();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [traerNuevas]);

  // Al buscar un número completo (8 dígitos) se trae todo el historial de ese cliente, aunque sea antiguo
  const telBuscado = busqueda.replace(/\D/g, '');
  useEffect(() => {
    if (telBuscado.length !== 8 || historialCompleto || telefonosBuscados.current.has(telBuscado)) return;
    const id = setTimeout(() => {
      telefonosBuscados.current.add(telBuscado);
      obtenerCitasDeTelefono(telBuscado)
        .then(lista => { if (lista.length) setCitas(prev => juntar(prev, lista)); })
        .catch(() => telefonosBuscados.current.delete(telBuscado));
    }, 400);
    return () => clearTimeout(id);
  }, [telBuscado, historialCompleto]);

  const hoy = fechaLocal(ahora);
  const minAhora = ahora.getHours() * 60 + ahora.getMinutes();

  const confirmarCancelacion = async () => {
    if (!citaParaCancelar || cancelando) return;
    const cita = citaParaCancelar;
    const eraPendiente = cita.estado === 'pendiente';
    const motivo = motivoCancelacion.trim() || (eraPendiente ? 'Reserva rechazada (no confirmada)' : '');
    const bloquear = bloquearTambien && !!cita.telefono && !esBloqueo(cita);
    setCancelando(true);
    try {
      await cancelarCita(cita, motivo);
      setCitas(prev => prev.map(c =>
        c.id === cita.id
          ? { ...c, estado: 'cancelada', motivoCancelacion: motivo || "Sin motivo especificado" }
          : c
      ));
      if (bloquear) {
        await bloquearNumero(cita.telefono!, { nombre: cita.clienteNombre, motivo: motivo || undefined });
        cargarBloqueados();
        toast.success(eraPendiente ? 'Reserva rechazada y número bloqueado' : 'Cita cancelada y número bloqueado',
          { description: 'Ese número ya no podrá reservar en la web.' });
      } else if (eraPendiente) {
        toast.success('Reserva rechazada y hora liberada');
      } else if (esBloqueo(cita) || !cita.telefono) {
        toast.success(esBloqueo(cita) ? "Horario desbloqueado" : "Cita cancelada y hora liberada");
      } else {
        toast.success("Cita cancelada y hora liberada", {
          description: `¿Le avisas a ${cita.clienteNombre}?`,
          duration: 10_000,
          action: { label: 'Avisar por WhatsApp', onClick: () => window.open(urlWhatsApp(cita.telefono, mensajeCancelacion(cita, hoy)), '_blank') },
        });
      }
    } catch {
      toast.error("No se pudo cancelar");
    } finally {
      setCancelando(false);
      setCitaParaCancelar(null);
      setMotivoCancelacion('');
      setBloquearTambien(false);
    }
  };

  const abrirCancelar = (cita: Cita) => { setCitaParaCancelar(cita); setMotivoCancelacion(''); setBloquearTambien(false); };

  const confirmar = async (cita: Cita) => {
    try {
      await confirmarCita(cita);
      setCitas(prev => prev.map(c => c.id === cita.id ? { ...c, estado: 'confirmada' } : c));
      toast.success(`Cita de ${cita.clienteNombre} confirmada`, {
        description: '¿Le respondes por WhatsApp?',
        duration: 10_000,
        action: cita.telefono ? { label: 'Responder', onClick: () => window.open(urlWhatsApp(cita.telefono, mensajeConfirmacion(cita, hoy)), '_blank') } : undefined,
      });
    } catch (e) {
      if (e instanceof Error && e.message === 'HORARIO_OCUPADO') {
        toast.error('Esa hora ya la reservó otra persona', { description: 'Escríbele al cliente para darle otro horario.' });
      } else {
        toast.error('No se pudo confirmar');
      }
    }
  };

  const marcar = async (cita: Cita, asistio: boolean | null) => {
    try {
      await marcarAsistencia(cita, asistio);
      setCitas(prev => prev.map(c => {
        if (c.id !== cita.id) return c;
        const copia = { ...c };
        if (asistio == null) delete copia.asistio; else copia.asistio = asistio;
        return copia;
      }));
    } catch {
      toast.error('No se pudo guardar');
    }
  };

  // ---------------- Datos para los resúmenes ----------------
  const activasHoy = citas.filter(c => c.fecha === hoy && activa(c));
  const citasHoy = activasHoy.filter(c => !esBloqueo(c));
  const enCurso = citasHoy.find(c => inicioDe(c) <= minAhora && minAhora < finDe(c));
  const pendientesHoy = citasHoy.filter(c => inicioDe(c) > minAhora);
  const proximaFutura = citas.find(c => c.fecha > hoy && activa(c) && !esBloqueo(c));
  const siguiente = pendientesHoy[0] ?? proximaFutura;

  const gananciaHoy = sumaPrecios(citasHoy.filter(cuenta));
  const sinPrecioHoy = citasHoy.filter(c => c.precio == null).length;
  const finSemana = sumarDias(hoy, 6);
  const citasSemana = citas.filter(c => c.fecha >= hoy && c.fecha <= finSemana && cuenta(c));
  const gananciaSemana = sumaPrecios(citasSemana);
  const canceladasProximas = citas.filter(c => c.fecha >= hoy && esCancelada(c) && !esBloqueo(c)).length;
  const porConfirmar = citas
    .filter(c => estadoDeCita(c, ahora.getTime()) === 'pendiente')
    .sort((a, b) => (a.creadoEn?.toMillis() ?? 0) - (b.creadoEn?.toMillis() ?? 0));
  const bloqueados = new Set((numerosBloqueados ?? []).map(n => n.telefono));
  const bloquesHoy: Bloque[] = activasHoy.map(bloqueDeCita);
  const porMarcar = citas.filter(c => cuenta(c) && c.asistio === undefined && (c.fecha < hoy || (c.fecha === hoy && finDe(c) <= minAhora))).length;

  // Historial de cada número: cuántas veces faltó (para avisar en sus próximas citas)
  const faltas = citas.reduce<Record<string, number>>((m, c) => {
    if (c.telefono && c.asistio === false) m[c.telefono] = (m[c.telefono] ?? 0) + 1;
    return m;
  }, {});
  // ...y cuántas veces reservó sin mandar el WhatsApp (reservas que vencieron)
  const sinConfirmar = citas.reduce<Record<string, number>>((m, c) => {
    if (c.telefono && estadoDeCita(c, ahora.getTime()) === 'vencida') m[c.telefono] = (m[c.telefono] ?? 0) + 1;
    return m;
  }, {});

  // ---------------- Búsqueda y grupos por día ----------------
  const texto = busqueda.trim().toLowerCase();
  const textoCodigo = texto.replace(/^#/, '');
  const citasFiltradas = texto
    ? citas.filter(c => !esBloqueo(c) && (c.telefono?.includes(texto) || c.clienteNombre.toLowerCase().includes(texto)
      || (textoCodigo.length >= 3 && c.codigo?.toLowerCase().includes(textoCodigo))))
    : citas;

  const citasPorFecha = citasFiltradas.reduce<Record<string, Cita[]>>((grupos, cita) => {
    (grupos[cita.fecha] ??= []).push(cita);
    return grupos;
  }, {});

  const todasLasFechas = Object.keys(citasPorFecha).sort();
  const fechasFuturas = texto ? todasLasFechas : todasLasFechas.filter(f => f >= hoy);
  const fechasPasadas = texto ? [] : todasLasFechas.filter(f => f < hoy).reverse();

  const busquedaCanceladas = citasFiltradas.filter(esCancelada).length;
  const busquedaNoVino = citasFiltradas.filter(c => c.asistio === false).length;
  const busquedaGastado = sumaPrecios(citasFiltradas.filter(c => cuenta(c) && c.fecha <= hoy));

  // Hoy y mañana se ven abiertos de entrada; los demás días se abren tocándolos
  const estaAbierto = (fecha: string) => texto ? true : fechasExpandidas[fecha] ?? (fecha === hoy || fecha === sumarDias(hoy, 1));
  const toggleFecha = (fecha: string) => setFechasExpandidas(prev => ({ ...prev, [fecha]: !estaAbierto(fecha) }));

  const tituloFecha = (f: string) => f === hoy ? 'Hoy' : f === sumarDias(hoy, 1) ? 'Mañana' : formatearFechaLarga(f);

  // ---------------- Tarjeta de cada cita ----------------
  const tarjetaBloqueo = (cita: Cita) => (
    <div key={cita.id} className={`flex items-center gap-3 p-3 rounded-2xl border border-dashed ${activa(cita) ? 'border-zinc-600 bg-[repeating-linear-gradient(-45deg,rgb(63_63_70/0.25)_0_10px,transparent_10px_20px)]' : 'border-zinc-800 opacity-50'}`}>
      <span className="w-[4.5rem] flex-shrink-0 flex flex-col items-center text-zinc-400"><IconoCandado className="w-5 h-5" /></span>
      <span className="flex-1 min-w-0">
        <span className={`block text-sm font-bold ${activa(cita) ? 'text-zinc-200' : 'text-zinc-500 line-through'}`}>{cita.clienteNombre}</span>
        <span className="block text-[11px] text-zinc-500">{horaBonita(cita)} – {aTextoBonito(finDe(cita))} · nadie puede reservar</span>
      </span>
      {activa(cita) && (
        <button onClick={() => abrirCancelar(cita)}
          className="text-xs font-bold text-zinc-300 px-3 py-2 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 transition-colors">Quitar</button>
      )}
    </div>
  );

  const tarjetaCita = (cita: Cita) => {
    if (esBloqueo(cita)) return tarjetaBloqueo(cita);
    const estado = estadoDeCita(cita, ahora.getTime());
    const cancelada = estado === 'cancelada' || estado === 'vencida'; // ya no ocupa la hora
    const porConfirmarla = estado === 'pendiente' || estado === 'vencida';
    const minVence = estado === 'pendiente' ? Math.max(1, Math.ceil(((venceEn(cita.creadoEn) ?? 0) - ahora.getTime()) / 60_000)) : 0;
    const vecesSinConfirmar = cita.telefono ? (sinConfirmar[cita.telefono] ?? 0) - (estado === 'vencida' ? 1 : 0) : 0;
    const esHoy = cita.fecha === hoy;
    const ahoraEnSilla = esHoy && !cancelada && inicioDe(cita) <= minAhora && minAhora < finDe(cita);
    const yaPaso = !cancelada && (cita.fecha < hoy || (esHoy && finDe(cita) <= minAhora));
    const resaltaTel = texto && cita.telefono?.includes(texto);
    const vecesFalto = cita.telefono ? faltas[cita.telefono] ?? 0 : 0;

    return (
      <div key={cita.id}
        className={`relative flex gap-3 p-3 sm:p-4 rounded-2xl border transition-colors
          ${estado === 'pendiente' ? 'bg-amber-950/25 border-amber-500/40'
            : cancelada ? 'bg-zinc-950/30 border-white/5 opacity-55'
            : ahoraEnSilla ? 'bg-red-950/40 border-red-500/50 shadow-[0_0_30px_-10px_rgb(220_38_38/0.6)]'
              : yaPaso ? `bg-zinc-950/40 border-white/5 ${cita.asistio === undefined ? '' : 'opacity-70'}`
                : 'vidrio-suave hover:border-white/20'}`}>
        {/* Hora */}
        <div className={`w-[4.5rem] flex-shrink-0 rounded-xl flex flex-col items-center justify-center py-2 border
          ${cancelada ? 'border-zinc-800 text-zinc-500' : ahoraEnSilla ? 'border-red-500/40 bg-red-600/20 text-white' : 'border-white/5 bg-zinc-900/70 text-red-400'}`}>
          <span className="text-sm font-black leading-none">{horaBonita(cita).replace(/ (AM|PM)$/, '')}</span>
          <span className="text-[9px] font-bold mt-1 opacity-80">{horaBonita(cita).slice(-2)}</span>
          {cita.duracion && <span className="text-[9px] text-zinc-500 mt-1">{formatearDuracion(cita.duracion)}</span>}
        </div>

        {/* Datos */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className={`font-bold truncate ${cancelada ? 'text-zinc-500 line-through' : 'text-white'}`}>{cita.clienteNombre}</h3>
            {ahoraEnSilla && <span className="text-[9px] font-black uppercase tracking-wider text-white bg-red-600 px-2 py-0.5 rounded-full">En la silla</span>}
            {estado === 'cancelada' && <span className="text-[9px] font-black uppercase tracking-wider text-red-400 border border-red-900/50 bg-red-950/40 px-2 py-0.5 rounded-full">Cancelada</span>}
            {estado === 'pendiente' && <span className="text-[9px] font-black uppercase tracking-wider text-amber-200 bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 rounded-full" title={`Si no la confirmas, la hora se libera en ${textoMinutos(minVence)}`}>Por confirmar · {textoMinutos(minVence)}</span>}
            {estado === 'vencida' && <span className="text-[9px] font-black uppercase tracking-wider text-zinc-400 border border-zinc-700 px-2 py-0.5 rounded-full" title="Nadie la confirmó a tiempo y la hora se liberó">No confirmó</span>}
            {cita.codigo && <span className="font-mono text-[10px] font-bold text-zinc-200 bg-zinc-800/80 border border-white/10 px-1.5 py-0.5 rounded-md" title="Código que viene en su WhatsApp">#{cita.codigo}</span>}
            {cita.telefono && bloqueados.has(cita.telefono) && <span className="text-[9px] font-black uppercase tracking-wider text-red-300 bg-red-950/60 border border-red-800/60 px-2 py-0.5 rounded-full" title="Este número no puede reservar en la web">⛔ Bloqueado</span>}
            {porConfirmarla && vecesSinConfirmar > 0 && <span className="text-[9px] font-black uppercase tracking-wider text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full" title="Otras reservas de este número que nunca confirmó">⚠ Sin confirmar {vecesSinConfirmar}× antes</span>}
            {cita.origen === 'panel' && <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400 border border-white/10 px-2 py-0.5 rounded-full" title="Agregada desde el panel">Manual</span>}
            {!cancelada && !yaPaso && vecesFalto > 0 && <span className="text-[9px] font-black uppercase tracking-wider text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full" title="Veces que no llegó a una cita">⚠ Faltó {vecesFalto}×</span>}
          </div>
          {cita.servicioNombre && (
            <p className="text-xs text-zinc-400 mt-0.5 leading-snug">
              {cita.servicioNombre}
              {cita.precio !== undefined && <span className={cita.precio != null ? 'text-zinc-200 font-bold' : ''}> · {formatearPrecio(cita.precio)}</span>}
              {inicioDe(cita) >= 20 * 60 && !cancelada && <span className="text-amber-400/80"> · nocturno</span>}
            </p>
          )}
          {cita.telefono && (
            <a href={`tel:+502${cita.telefono}`} className={`inline-flex items-center gap-1 text-[11px] mt-1.5 px-2 py-0.5 rounded-md border transition-colors
              ${resaltaTel ? 'bg-yellow-900/30 text-yellow-400 border-yellow-800' : 'text-zinc-400 border-white/5 bg-zinc-900/60 hover:text-white'}`}>
              <IconoTelefono className="w-3 h-3" /> {cita.telefono.replace(/(\d{4})(\d{4})/, '$1-$2')}
            </a>
          )}
          {cancelada && cita.motivoCancelacion && <p className="text-[11px] text-zinc-500 italic mt-1 truncate">“{cita.motivoCancelacion}”</p>}

          {/* ¿Vino o no vino? (cuando la cita ya empezó) */}
          {estado === 'confirmada' && (yaPaso || ahoraEnSilla) && (
            cita.asistio === undefined ? (
              <div className="flex gap-1.5 mt-2">
                <button onClick={() => marcar(cita, true)} className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 transition-colors">✓ Vino</button>
                <button onClick={() => marcar(cita, false)} className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-red-500/10 text-red-300 border border-red-500/25 hover:bg-red-500/20 transition-colors">✗ No vino</button>
              </div>
            ) : (
              <button onClick={() => marcar(cita, null)} title="Tocar para quitar la marca"
                className={`mt-2 text-[11px] font-bold px-3 py-1 rounded-lg border ${cita.asistio ? 'text-emerald-300 border-emerald-500/25 bg-emerald-500/10' : 'text-red-300 border-red-500/25 bg-red-500/10'}`}>
                {cita.asistio ? '✓ Vino' : '✗ No vino'} <span className="text-zinc-500 font-normal">· deshacer</span>
              </button>
            )
          )}

          {/* Reserva de la web: confirmar cuando llega su WhatsApp, o rechazarla */}
          {porConfirmarla && cita.fecha >= hoy && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              <button onClick={() => confirmar(cita)} className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 transition-colors">
                ✓ {estado === 'vencida' ? 'Confirmar igual' : 'Confirmar'}
              </button>
              <button onClick={() => abrirCancelar(cita)} className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-zinc-800/70 text-zinc-300 border border-white/10 hover:bg-zinc-700 transition-colors">
                ✗ {estado === 'vencida' ? 'Descartar' : 'Rechazar'}
              </button>
            </div>
          )}
        </div>

        {/* Acciones */}
        {estado === 'confirmada' && !yaPaso && (
          <div className="flex flex-col sm:flex-row gap-1.5 flex-shrink-0 self-center">
            {cita.telefono && <a href={urlWhatsApp(cita.telefono, mensajeRecordatorio(cita, hoy))} target="_blank" rel="noopener noreferrer"
              className="w-9 h-9 rounded-full flex items-center justify-center text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 transition-colors"
              title="Enviar recordatorio por WhatsApp" aria-label={`Enviar recordatorio a ${cita.clienteNombre}`}>
              <IconoWhatsApp />
            </a>}
            <button onClick={() => abrirCancelar(cita)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-400 bg-zinc-800/60 border border-white/5 hover:text-red-400 hover:bg-red-950/50 transition-colors"
              title="Cancelar cita" aria-label={`Cancelar la cita de ${cita.clienteNombre}`}>
              <IconoX />
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderGrupoFechas = (fechas: string[]) => fechas.map((fecha) => {
    const abierto = estaAbierto(fecha);
    const lista = citasPorFecha[fecha];
    const activas = lista.filter(c => activa(c) && !esBloqueo(c));
    const total = sumaPrecios(activas.filter(cuenta));
    return (
      <section key={fecha} className="tarjeta-vidrio rounded-3xl overflow-hidden">
        <button onClick={() => toggleFecha(fecha)} aria-expanded={abierto}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-white/[0.03] transition-colors">
          <span className="flex items-center gap-3 min-w-0">
            <span className={`w-1.5 h-8 rounded-full ${fecha === hoy ? 'bg-red-500 shadow-[0_0_12px_rgb(239_68_68/0.7)]' : abierto ? 'bg-zinc-500' : 'bg-zinc-700'}`} />
            <span className="min-w-0">
              <span className={`block font-black ${abierto ? 'text-white' : 'text-zinc-300'} ${fecha === hoy ? 'text-lg' : 'text-base'}`}>{tituloFecha(fecha)}</span>
              {(fecha === hoy || fecha === sumarDias(hoy, 1)) && <span className="block text-[11px] text-zinc-500">{formatearFechaLarga(fecha)}</span>}
            </span>
          </span>
          <span className="flex items-center gap-2 flex-shrink-0">
            <span className="text-[11px] text-zinc-400 vidrio-suave px-2.5 py-1 rounded-full">
              {activas.length} {activas.length === 1 ? 'cita' : 'citas'}{total > 0 && <span className="text-zinc-200 font-bold"> · Q{total}</span>}
            </span>
            <IconoChevron className={`w-5 h-5 text-zinc-500 transition-transform duration-300 ${abierto ? '' : '-rotate-90'}`} />
          </span>
        </button>
        {abierto && (
          <div className="px-3 pb-3 space-y-2 entrar">
            {lista.map(tarjetaCita)}
          </div>
        )}
      </section>
    );
  });

  // ---------------------------------------------------------------------
  return (
    <div className="min-h-dvh relative font-sans text-gray-200">
      <FondoBarberia />

      {/* ============ Modal de cancelación ============ */}
      {citaParaCancelar && (
        <div className="aparecer fixed inset-0 bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center z-50 p-4" onClick={() => !cancelando && setCitaParaCancelar(null)}>
          <div className="subir-hoja vidrio-liquido vidrio-solido p-6 rounded-[2rem] max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-white mb-1">{esBloqueo(citaParaCancelar) ? 'Quitar bloqueo' : citaParaCancelar.estado === 'pendiente' ? 'Rechazar reserva' : 'Cancelar cita'}</h3>
            <p className="text-zinc-400 text-sm mb-4">
              <span className="text-white font-bold">{citaParaCancelar.clienteNombre}</span> · {tituloFecha(citaParaCancelar.fecha)} · {horaBonita(citaParaCancelar)}
            </p>
            {!esBloqueo(citaParaCancelar) && <textarea value={motivoCancelacion} onChange={(e) => setMotivoCancelacion(e.target.value)} placeholder="Motivo (opcional)..." className="vidrio-suave w-full rounded-2xl p-3 text-sm text-white focus:border-red-600 outline-none resize-none h-24 mb-2 placeholder:text-zinc-500" autoFocus />}
            {!esBloqueo(citaParaCancelar) && citaParaCancelar.telefono && !bloqueados.has(citaParaCancelar.telefono) && (
              <label className="flex items-start gap-2.5 text-sm text-zinc-200 mb-3 p-3 rounded-2xl vidrio-suave cursor-pointer">
                <input type="checkbox" checked={bloquearTambien} onChange={e => setBloquearTambien(e.target.checked)} className="mt-0.5 w-4 h-4 accent-red-600 flex-shrink-0" />
                <span>Bloquear este número
                  <span className="block text-[11px] text-zinc-500">{citaParaCancelar.telefono.replace(/(\d{4})(\d{4})/, '$1-$2')} ya no podrá reservar en la web. Se quita en Ajustes.</span>
                </span>
              </label>
            )}
            <p className="text-[11px] text-zinc-500 mb-5">La hora queda libre en la web al instante.{!esBloqueo(citaParaCancelar) && citaParaCancelar.telefono && citaParaCancelar.estado !== 'pendiente' && !bloquearTambien && ' Después podrás avisarle por WhatsApp.'}</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setCitaParaCancelar(null)} disabled={cancelando} className="vidrio-suave px-4 py-2.5 rounded-xl text-sm font-bold text-zinc-300 hover:text-white transition-colors">Volver</button>
              <button onClick={confirmarCancelacion} disabled={cancelando} className="px-4 py-2.5 rounded-xl text-sm font-bold bg-red-700 text-white hover:bg-red-600 shadow-lg shadow-red-900/20 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-wait">{cancelando ? 'Guardando...' : esBloqueo(citaParaCancelar) ? 'Sí, quitar' : citaParaCancelar.estado === 'pendiente' ? 'Sí, rechazar' : 'Sí, cancelar'}</button>
            </div>
          </div>
        </div>
      )}

      <div className="relative z-10 max-w-3xl lg:max-w-6xl mx-auto px-4 lg:px-8 py-6 md:py-10 pb-28">
        {/* ============ Encabezado ============ */}
        <header className="entrar flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3 min-w-0">
            <img src={logoImg} alt="" className="w-12 h-12 object-contain drop-shadow-[0_0_15px_rgba(255,255,255,0.15)]" />
            <div className="min-w-0">
              <p className="text-xs text-zinc-400">{saludo(ahora.getHours())},</p>
              <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight truncate leading-tight">{NOMBRE_BARBERO}</h1>
              <p className="text-[11px] text-zinc-500">{formatearFechaLarga(hoy)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={() => traerNuevas()} disabled={loading} aria-label="Actualizar" title="Actualizar"
              className="vidrio-pildora w-10 h-10 rounded-full flex items-center justify-center text-zinc-300 hover:text-white active:scale-90 transition disabled:opacity-50">
              <IconoRecargar className={`w-4 h-4 ${loading ? 'motion-safe:animate-spin' : ''}`} />
            </button>
            {onLogout && (
              <button onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión"
                className="vidrio-pildora w-10 h-10 rounded-full flex items-center justify-center text-zinc-300 hover:text-red-400 active:scale-90 transition">
                <IconoSalir />
              </button>
            )}
          </div>
        </header>

        {sinPermiso ? (
          <div className="tarjeta-vidrio text-center py-10 px-6 rounded-3xl border-red-900/50">
            <p className="text-white font-bold mb-2">Esta cuenta no tiene permiso de administrador</p>
            <p className="text-zinc-400 text-sm">Agrega su UID a la colección <code className="text-red-300">admins</code> en la consola de Firebase.</p>
          </div>
        ) : loading && citas.length === 0 ? (
          <div className="text-center py-20 text-zinc-500 animate-pulse">Cargando agenda...</div>
        ) : (
          <>
            {/* ============ Pestañas ============ */}
            <nav className="vidrio-pildora grid grid-cols-3 gap-1 p-1 mb-5 lg:mb-6 rounded-full lg:max-w-md" role="tablist">
              {([['agenda', 'Agenda'], ['resumen', 'Resumen'], ['ajustes', 'Ajustes']] as const).map(([id, txt]) => (
                <button key={id} role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)}
                  className={`py-2.5 rounded-full text-sm font-bold transition-colors ${pestana === id ? 'bg-gradient-to-b from-red-600 to-red-700 text-white shadow-lg shadow-red-900/40 shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]' : 'text-zinc-400 hover:text-white'}`}>
                  {txt}
                </button>
              ))}
            </nav>

            {pestana === 'resumen' && <Resumen />}

            {pestana === 'ajustes' && (
              <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
                <DiasLibres citas={citas} onCambio={() => setVersionDias(v => v + 1)} />
                <HorariosEspeciales onCambio={() => setVersionDias(v => v + 1)} />
                <DestacadosAdmin />
                <NumerosBloqueados numeros={numerosBloqueados} onCambio={cargarBloqueados} />
                <InstalarApp />
                <section className="tarjeta-vidrio rounded-3xl p-5 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <h2 className="text-sm font-black text-white">Acerca del sistema</h2>
                    <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">Versión {VERSION.slice(1)} · actualizada el {FECHA_VERSION}</p>
                    <p className="text-xs text-zinc-500 mt-0.5">Desarrollado por {CREDITOS.nombre}</p>
                  </div>
                  <a href={enlaceCreditos(`panel, versión ${VERSION}`)} target="_blank" rel="noopener noreferrer"
                    className="flex-shrink-0 inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl bg-emerald-600/15 text-emerald-300 border border-emerald-500/25 hover:bg-emerald-600/25 transition-colors">
                    <IconoWhatsApp className="w-3.5 h-3.5" /> Soporte
                  </a>
                </section>
              </div>
            )}

            {pestana === 'agenda' && <>
            {/* En computadora: resumen a la izquierda, buscador y agenda a la derecha */}
            <div className="lg:grid lg:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] lg:gap-6 lg:items-start">
            <aside>
            {/* ============ Reservas por confirmar ============ */}
            {!texto && porConfirmar.length > 0 && (
              <section className="entrar mb-4 rounded-3xl border border-amber-500/30 bg-amber-950/20 backdrop-blur p-3 sm:p-4" aria-label="Reservas por confirmar">
                <div className="flex items-center gap-2 px-1">
                  <span className="w-2 h-2 rounded-full bg-amber-400 motion-safe:animate-pulse" />
                  <h2 className="text-sm font-black text-amber-100">
                    {porConfirmar.length} {porConfirmar.length === 1 ? 'reserva' : 'reservas'} por confirmar
                  </h2>
                </div>
                <p className="text-[11px] text-amber-200/70 px-1 mt-1 mb-3">
                  Confírmala cuando te llegue su WhatsApp con el mismo código. Si no, la hora se libera sola a las {TIEMPO_PARA_CONFIRMAR}.
                </p>
                <div className="space-y-3">
                  {porConfirmar.map(c => (
                    <div key={c.id}>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 px-1 mb-1">{tituloFecha(c.fecha)}</p>
                      {tarjetaCita(c)}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* ============ Estado + siguiente cliente ============ */}
            {!texto && (
              <div className="entrar grid gap-3 mb-4" style={{ '--i': 1 } as React.CSSProperties}>
                <EstadoBarberia key={versionDias} bloquesHoy={bloquesHoy} className="w-full sm:w-auto sm:self-start" />

                <div className="tarjeta-vidrio rounded-3xl p-4 sm:p-5">
                  {enCurso && (
                    <div className="flex items-center gap-2 text-xs mb-3 pb-3 border-b border-white/5">
                      <span className="w-2 h-2 rounded-full bg-red-500 motion-safe:animate-pulse" />
                      <span className="text-zinc-400">En la silla:</span>
                      <span className="text-white font-bold truncate">{enCurso.clienteNombre}</span>
                      <span className="text-zinc-500 ml-auto flex-shrink-0">termina {aTextoBonito(finDe(enCurso))}</span>
                    </div>
                  )}
                  {siguiente ? (
                    <div className="flex items-center gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">
                          Siguiente cliente · {siguiente.fecha === hoy ? enCuanto(inicioDe(siguiente) - minAhora) : tituloFecha(siguiente.fecha).toLowerCase()}
                        </p>
                        <p className="text-xl font-black text-white mt-1 truncate">{siguiente.clienteNombre}</p>
                        <p className="text-sm text-zinc-400 truncate">
                          {horaBonita(siguiente)}{siguiente.servicioNombre && ` · ${siguiente.servicioNombre}`}{siguiente.precio != null && ` · Q${siguiente.precio}`}
                        </p>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        {siguiente.telefono && (
                          <a href={`tel:+502${siguiente.telefono}`} aria-label={`Llamar a ${siguiente.clienteNombre}`}
                            className="w-11 h-11 rounded-full flex items-center justify-center bg-zinc-800/80 border border-white/10 text-zinc-200 hover:bg-zinc-700 transition-colors"><IconoTelefono /></a>
                        )}
                        <a href={urlWhatsApp(siguiente.telefono, mensajeRecordatorio(siguiente, hoy))} target="_blank" rel="noopener noreferrer" aria-label={`Recordarle a ${siguiente.clienteNombre} por WhatsApp`}
                          className="w-11 h-11 rounded-full flex items-center justify-center bg-emerald-600 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-900/30 transition-colors"><IconoWhatsApp /></a>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-400 text-center py-2">No hay citas próximas. ¡Buen momento para un descanso! ☕</p>
                  )}
                </div>
              </div>
            )}

            {/* ============ Números ============ */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 mb-6 lg:mb-4">
              {!texto ? (
                <>
                  <Tarjeta i={2} valor={citasHoy.length} etiqueta="Citas hoy" detalle={citasHoy.length ? `${pendientesHoy.length} por atender` : 'Día libre'} />
                  <Tarjeta i={3} valor={`Q${gananciaHoy}`} etiqueta="Ganancia hoy" detalle={sinPrecioHoy ? `+ ${sinPrecioHoy} a consultar` : 'estimada, sin recargos'} color="text-emerald-400" />
                  <Tarjeta i={4} valor={citasSemana.length} etiqueta="Próx. 7 días" detalle={`≈ Q${gananciaSemana}`} />
                  <Tarjeta i={5} valor={canceladasProximas} etiqueta="Canceladas" detalle="de hoy en adelante" color={canceladasProximas ? 'text-red-400' : 'text-white'} />
                </>
              ) : (
                <>
                  <Tarjeta i={0} valor={citasFiltradas.length} etiqueta="Visitas" detalle="en total" color="text-blue-300" />
                  <Tarjeta i={1} valor={busquedaNoVino} etiqueta="No vino" color={busquedaNoVino ? 'text-amber-400' : 'text-white'} />
                  <Tarjeta i={2} valor={busquedaCanceladas} etiqueta="Canceladas" color={busquedaCanceladas ? 'text-red-400' : 'text-white'} />
                  <Tarjeta i={3} valor={`Q${busquedaGastado}`} etiqueta="Ha gastado" detalle="citas hasta hoy" color="text-emerald-400" />
                </>
              )}
            </div>

            {porMarcar > 0 && !texto && (
              <p className="mb-4 text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/20 rounded-2xl px-4 py-3">
                Tienes <b>{porMarcar}</b> {porMarcar === 1 ? 'cita pasada' : 'citas pasadas'} sin marcar si el cliente vino. Márcalas para que el resumen salga exacto y se avise cuando alguien falta seguido.
              </p>
            )}

            </aside>

            <div className="min-w-0">
            {/* ============ Buscador ============ */}
            <div className="relative mb-2">
              <IconoBuscar className="w-[18px] h-[18px] text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar cliente por nombre o celular..."
                className="w-full vidrio-pildora text-white text-sm rounded-2xl pl-11 pr-4 py-3.5 focus:border-red-600 focus:ring-1 focus:ring-red-600 outline-none transition-all placeholder:text-zinc-500" />
            </div>
            <p className="mb-6 text-[11px] text-zinc-500 text-right">
              {historialCompleto ? 'Mostrando todo el historial' : <>Últimos {DIAS_HISTORIAL} días en adelante · escribe el número completo para ver todo su historial ·{' '}
                <button onClick={() => setHistorialCompleto(true)} className="text-zinc-400 underline hover:text-white">ver todo</button></>}
            </p>

            {/* ============ Agenda ============ */}
            <div className="space-y-3">
              {todasLasFechas.length === 0 ? (
                <div className="tarjeta-vidrio text-center py-10 rounded-3xl"><p className="text-zinc-400">{texto ? `No se encontraron citas para "${busqueda}"` : "No hay citas registradas aún."}</p></div>
              ) : !texto && fechasFuturas.length === 0 ? (
                <div className="tarjeta-vidrio text-center py-8 rounded-3xl"><p className="text-zinc-400 text-sm">No hay citas de hoy en adelante.</p></div>
              ) : null}

              {renderGrupoFechas(fechasFuturas)}

              {!texto && fechasPasadas.length > 0 && (
                <div className="pt-6">
                  <button onClick={() => setMostrarHistorial(!mostrarHistorial)} aria-expanded={mostrarHistorial}
                    className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors mx-auto text-sm font-medium px-4 py-2 rounded-full bg-zinc-900/60 border border-white/5">
                    {mostrarHistorial ? 'Ocultar' : 'Ver'} días anteriores ({fechasPasadas.length})
                    <IconoChevron className={`w-4 h-4 transition-transform duration-300 ${mostrarHistorial ? 'rotate-180' : ''}`} />
                  </button>
                  {mostrarHistorial && <div className="space-y-3 mt-4">{renderGrupoFechas(fechasPasadas)}</div>}
                </div>
              )}
            </div>
            </div>
            </div>

            {/* Botón flotante: nueva cita / bloquear horario */}
            <button onClick={() => setNuevaCita(true)} aria-label="Agregar cita o bloquear horario" title="Agregar cita o bloquear horario"
              className="boton-brillo fixed z-40 right-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] w-14 h-14 rounded-full flex items-center justify-center bg-gradient-to-br from-red-600 to-red-800 text-white shadow-xl shadow-red-900/50 active:scale-95 transition-transform">
              <IconoMas />
            </button>
            </>}
          </>
        )}
      </div>

      {nuevaCita && <NuevaCita onCerrar={() => setNuevaCita(false)} onCreada={() => traerNuevas()} />}
    </div>
  );
}
