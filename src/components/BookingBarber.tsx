import { useState, useEffect, useRef, useCallback } from 'react';
import { crearCita, obtenerBloquesOcupados } from '../services/citas';
import { toast } from 'sonner';
import Logo3D from './Logo3D';
import FondoBarberia from './FondoBarberia';
import ClientesDestacados from './ClientesDestacados';
import type { Destacado } from '../data/destacados';
import { obtenerDestacados } from '../services/destacados';
import qrPagoImg from '../assets/pago/qr-banrural.webp';
import { useTema, cambiarTema } from '../hooks/useTema';
import EstadoBarberia from './EstadoBarberia';
import { useDiasLibres } from '../hooks/useDiasLibres';
import { TIEMPO_PARA_CONFIRMAR, NOMBRE_BARBERO, esNavidad, PAGO_QR } from '../data/negocio';
import { Nieve, SaludoNavidad } from './Navidad';
import { VERSION, FECHA_VERSION, CREDITOS, enlaceCreditos } from '../data/version';
import {
  SERVICIOS, CATEGORIAS, formatearPrecio, formatearDuracion, type Servicio,
} from '../data/servicios';
import {
  fechaLocal, sumarDias, diaDeSemana, formatearFechaLarga, aTexto, aTextoBonito,
  calcularHorasDisponibles, INICIO_RECARGO, especialDelDia, textoHorario, type Bloque,
} from '../utils/horarios';

const NUMERO_BARBERO = "50256927575";

// 👇 INTERRUPTOR DE EMERGENCIA (Falso = abierto al público, True = mensaje rojo de cerrado total)
const MODO_EMERGENCIA = false;

// 👇 FECHA ÚNICA (Si quieres que SOLO se pueda reservar un día, ponlo aquí. Para normalidad, déjalo vacío: "")
const FECHA_UNICA = "";

// 👇 FECHAS BLOQUEADAS: ahora se ponen desde el panel (Ajustes → Días libres).
//    También se pueden fijar en código en src/data/negocio.ts

// 👇 Cuántos días hacia adelante se muestran en la barra de fechas
const DIAS_VISIBLES = 21;

const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// ---------------------------------------------------------------------
// Íconos pequeños
// ---------------------------------------------------------------------
const IconoServicio = ({ tipo, className = '' }: { tipo?: Servicio['icono']; className?: string }) => {
  const props = { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className };
  if (tipo === 'barba') return (
    <svg {...props}><path d="M5 6v4a7 7 0 0 0 14 0V6" /><path d="M9 14c1 .8 2 1 3 1s2-.2 3-1" /><path d="M8 19c1.2 1.3 2.6 2 4 2s2.8-.7 4-2" /></svg>
  );
  if (tipo === 'ceja') return (
    <svg {...props}><path d="M3 10c3-3 7-4 11-3" /><path d="M14 7c2.5.5 5 1.8 7 4" /><circle cx="12" cy="16" r="3" /><path d="M5 16c2-2.5 4.5-3.5 7-3.5s5 1 7 3.5" /></svg>
  );
  return (
    <svg {...props}><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><line x1="20" x2="8.12" y1="4" y2="15.88" /><line x1="14.47" x2="20" y1="14.48" y2="20" /><line x1="8.12" x2="12" y1="8.12" y2="12" /></svg>
  );
};

const IconoCheck = ({ className = '' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M20 6 9 17l-5-5" /></svg>
);

const IconoLuna = ({ className = '' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /></svg>
);

const IconoSol = ({ className = '' }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2m-7.07-2.93 1.41-1.41M17.66 6.34l1.41-1.41M2 12h2m16 0h2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41" /></svg>
);

const NumeroPaso = ({ n, activo }: { n: number; activo: boolean }) => (
  <span className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center flex-shrink-0 ${activo ? 'tema-fijo bg-red-600 text-white shadow-[0_0_12px_rgb(220_38_38/0.5)]' : 'bg-zinc-800 text-zinc-500'}`}>{n}</span>
);

// ---------------------------------------------------------------------

export default function BookingBarber() {
  const hoy = fechaLocal();
  const tema = useTema();
  const navidad = esNavidad();
  const [servicio, setServicio] = useState<Servicio | null>(null);
  const [date, setDate] = useState(FECHA_UNICA || hoy);
  const [ocupadas, setOcupadas] = useState<Bloque[]>([]);
  const [horaSel, setHoraSel] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pago, setPago] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [loading, setLoading] = useState(false);
  const [errorCarga, setErrorCarga] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const [galeria, setGaleria] = useState<{ servicio: Servicio; idx: number } | null>(null);
  const [destacado, setDestacado] = useState<number | null>(null);
  const [destacados, setDestacados] = useState<Destacado[] | null>(null);
  const pedirDestacados = useCallback(() => { obtenerDestacados().then(r => setDestacados(r.lista)); }, []);
  const DESTACADOS = destacados ?? [];

  const paso2Ref = useRef<HTMLDivElement>(null);
  const paso1Ref = useRef<HTMLDivElement>(null);

  const { fechas: FECHAS_BLOQUEADAS, motivos, especiales } = useDiasLibres();
  const especialHoy = especialDelDia(date, especiales);
  // Horario especial que se ve en los días que se pueden reservar (para avisarlo en el pie)
  const especialProximo = especiales.find(e => e.hasta >= hoy && e.desde <= sumarDias(hoy, DIAS_VISIBLES - 1));
  const isDiaBloqueado = FECHAS_BLOQUEADAS.includes(date);

  // Días que se muestran en la barra
  const dias = FECHA_UNICA ? [FECHA_UNICA] : Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoy, i));
  if (!dias.includes(date)) dias.push(date);

  useEffect(() => {
    if (MODO_EMERGENCIA || isDiaBloqueado) return;
    let cancelado = false;
    const fetchSlots = async () => {
      setLoading(true);
      setOcupadas([]);
      setErrorCarga(false);
      try {
        const bloques = await obtenerBloquesOcupados(date, { forzar: recarga > 0 });
        if (!cancelado) setOcupadas(bloques);
      } catch (e) {
        console.error("No se pudo cargar la disponibilidad", e);
        if (!cancelado) setErrorCarga(true); // NO mostrar horas como libres si no sabemos
      } finally {
        if (!cancelado) setLoading(false);
      }
    };
    fetchSlots();
    return () => { cancelado = true; };
  }, [date, isDiaBloqueado, recarga]);

  // Cada pantalla (foto abierta, servicio elegido) deja una entrada en el historial, así el botón
  // "atrás" del celular regresa un paso en vez de sacar al cliente de la página.
  const volverAlMenu = () => {
    setServicio(null);
    setHoraSel(null);
    setTimeout(() => paso1Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };

  const verFotos = (s: Servicio) => {
    setGaleria({ servicio: s, idx: 0 });
    history.pushState({ ...history.state, jb: 'galeria' }, '');
  };

  const cerrarFotos = () => {
    if (history.state?.jb === 'galeria') history.back(); // el "popstate" la cierra
    else setGaleria(null);
  };

  // Foto grande de un cliente destacado (el botón "atrás" del celular la cierra)
  const verDestacado = (i: number) => {
    setDestacado(i);
    history.pushState({ ...history.state, jb: 'destacado' }, '');
  };
  const cerrarDestacado = () => {
    if (history.state?.jb === 'destacado') history.back();
    else setDestacado(null);
  };

  const elegirServicio = (s: Servicio) => {
    if (history.state?.jb === 'galeria') history.replaceState({ ...history.state, jb: 'servicio' }, '');
    else history.pushState({ ...history.state, jb: 'servicio' }, '');
    setServicio(s);
    setGaleria(null);
    setTimeout(() => paso2Ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };

  const cambiarServicio = () => {
    if (history.state?.jb === 'servicio') history.back(); // el "popstate" regresa al menú
    else volverAlMenu();
  };

  useEffect(() => {
    const alRegresar = () => {
      if (galeria) { setGaleria(null); return; }
      if (destacado != null) { setDestacado(null); return; }
      if (horaSel != null) { setHoraSel(null); history.pushState({ ...history.state, jb: 'servicio' }, ''); return; }
      if (servicio) volverAlMenu();
    };
    const conTecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (galeria) cerrarFotos();
      else if (destacado != null) cerrarDestacado();
    };
    window.addEventListener('popstate', alRegresar);
    window.addEventListener('keydown', conTecla);
    return () => { window.removeEventListener('popstate', alRegresar); window.removeEventListener('keydown', conTecla); };
  });

  const horasDisponibles = servicio && !isDiaBloqueado
    ? calcularHorasDisponibles(date, servicio.duracion, ocupadas)
    : [];

  const grupos = [
    { titulo: 'Mañana', horas: horasDisponibles.filter(h => h < 13 * 60), noche: false },
    { titulo: 'Tarde', horas: horasDisponibles.filter(h => h >= 13 * 60 && h < INICIO_RECARGO), noche: false },
    { titulo: 'Noche', horas: horasDisponibles.filter(h => h >= INICIO_RECARGO), noche: true },
  ].filter(g => g.horas.length > 0);

  const aplicaRecargo = horaSel != null && horaSel >= INICIO_RECARGO;
  const telefonoLimpio = phone.replace(/\D/g, '');
  const telefonoValido = telefonoLimpio.length === 8;

  const cerrarModal = () => { setHoraSel(null); };

  const handleBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!servicio || horaSel == null || !name.trim()) return;
    if (!telefonoValido) { toast.error("Escribe tu número de 8 dígitos"); return; }

    const horaInicio = aTexto(horaSel);
    const horaFin = aTexto(horaSel + servicio.duracion);
    setSubmitting(true);
    try {
      const { codigo } = await crearCita({
        clienteNombre: name.trim(),
        telefono: telefonoLimpio,
        fecha: date,
        hora: horaInicio,
        horaFin,
        servicioId: servicio.id,
        servicioNombre: servicio.nombre,
        duracion: servicio.duracion,
        precio: servicio.precio,
      });
      toast.success(`¡Hora apartada: ${aTextoBonito(horaSel)}!`, { description: 'Envía el WhatsApp que se abrirá para confirmarla.', duration: 5000 });
      setOcupadas(prev => [...prev, { inicio: horaSel, fin: horaSel + servicio.duracion }]);

      const notaRecargo = aplicaRecargo ? "\n*(Enterado del recargo extra por horario nocturno)* 🌙" : "";
      const precioTxt = servicio.precio != null ? ` — Q${servicio.precio}` : '';
      const mensaje =
        `Hola, soy *${name.trim()}*. 👋\n` +
        `Acabo de reservar en la web:\n` +
        `✂️ *${servicio.nombre}* (${formatearDuracion(servicio.duracion)})${precioTxt}\n` +
        `📅 *${formatearFechaLarga(date)}*\n` +
        `🕒 *${aTextoBonito(horaSel)}* a *${aTextoBonito(horaSel + servicio.duracion)}*\n` +
        `Mi número es: ${telefonoLimpio}.${notaRecargo}\n` +
        (pago === 'transferencia' ? `📲 Pago: *Transferencia* (QR ${PAGO_QR.banco})\n` : `💵 Pago: *Efectivo*\n`) +
        `🔖 Código de reserva: *#${codigo}*\n¡Nos vemos! 💈`;

      const urlWhatsApp = `https://api.whatsapp.com/send?phone=${NUMERO_BARBERO}&text=${encodeURIComponent(mensaje)}`;
      setTimeout(() => { window.location.href = urlWhatsApp; }, 500);
      cerrarModal();
    } catch (error) {
      if (error instanceof Error && error.message === 'HORARIO_OCUPADO') {
        toast.error("Alguien acaba de tomar ese horario", { description: "Elige otra hora, por favor." });
        cerrarModal();
        setRecarga(r => r + 1);
      } else if ((error as { code?: string }).code === 'permission-denied') {
        // Día libre puesto hace un momento o número bloqueado: no se explica el motivo
        toast.error("No se pudo completar la reserva", { description: `Escríbele a ${NOMBRE_BARBERO} por WhatsApp para agendar.` });
      } else {
        toast.error("Hubo un error al reservar");
      }
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------- Tarjetas de servicio ----------------
  const tarjetaFoto = (s: Servicio, i: number) => {
    const activo = servicio?.id === s.id;
    return (
      <div key={s.id} style={{ '--i': i } as React.CSSProperties}
        className={`tema-fijo entrar group relative rounded-2xl overflow-hidden border transition-[border-color,box-shadow] duration-300 ${activo ? 'border-red-500 ring-2 ring-red-600/60' : 'border-white/5 hover:border-red-500/40 hover:shadow-[0_10px_40px_-10px_rgb(220_38_38/0.45)]'}`}>
        <button type="button" onClick={() => verFotos(s)} aria-label={`Ver ${s.nombre}`} className="block w-full text-left active:scale-[0.98] transition-transform touch-manipulation">
          <div className="aspect-[4/5] bg-zinc-900 overflow-hidden">
            <img src={s.fotos[0]} alt={s.nombre} loading="lazy" decoding="async" className="w-full h-full object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-105" />
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pt-14 pb-2 px-2">
            <div className="vidrio-pildora rounded-xl px-2.5 py-2">
            <p className="text-white font-bold text-sm leading-tight">{s.nombre}</p>
            <div className="flex items-center justify-between gap-2 mt-1">
              <span className="text-[11px] text-zinc-300 whitespace-nowrap">{formatearDuracion(s.duracion)}</span>
              <span className={`text-[11px] px-2 py-0.5 rounded-full whitespace-nowrap ${s.precio != null ? 'bg-red-600/90 text-white font-black' : 'bg-white/10 text-zinc-300'}`}>{formatearPrecio(s.precio)}</span>
            </div>
            </div>
          </div>
        </button>
        {activo && (
          <span className="absolute top-2 left-2 w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg"><IconoCheck className="w-4 h-4" /></span>
        )}
        <span aria-hidden="true"
          className="vidrio-pildora pointer-events-none absolute top-2 right-2 h-7 px-2 rounded-full text-zinc-100 text-[10px] font-bold flex items-center gap-1 border border-white/10">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
          {s.fotos.length > 1 ? `${s.fotos.length} fotos` : 'Ver'}
        </span>
      </div>
    );
  };

  const filaServicio = (s: Servicio, i: number) => {
    const activo = servicio?.id === s.id;
    return (
      <button key={s.id} type="button" onClick={() => elegirServicio(s)} style={{ '--i': i } as React.CSSProperties}
        className={`entrar w-full flex items-center gap-3 p-3 rounded-2xl border text-left transition-all active:scale-[0.98] touch-manipulation ${activo ? 'border-red-500 ring-2 ring-red-600/60 bg-zinc-900/70' : 'vidrio-suave hover:border-red-500/40'}`}>
        <span className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${activo ? 'tema-fijo bg-red-600 text-white' : 'vidrio-pildora text-zinc-300'}`}>
          {activo ? <IconoCheck className="w-5 h-5" /> : <IconoServicio tipo={s.icono} className="w-6 h-6" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-white font-bold text-sm">{s.nombre}</span>
          <span className="block text-[11px] text-zinc-400 mt-0.5">{formatearDuracion(s.duracion)}</span>
        </span>
        <span className={`text-sm flex-shrink-0 ${s.precio != null ? 'text-white font-black' : 'text-zinc-500 text-[11px]'}`}>{formatearPrecio(s.precio)}</span>
      </button>
    );
  };

  return (
    <div className={`tema-publico ${navidad ? 'navidad' : ''} min-h-dvh relative flex flex-col items-center py-8 px-4 font-sans text-gray-200`}>
      <FondoBarberia />
      {navidad && <Nieve />}

      {/* Botón de modo oscuro / claro */}
      <button type="button" onClick={(e) => cambiarTema({ x: e.clientX, y: e.clientY })}
        aria-label={tema === 'claro' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'} title={tema === 'claro' ? 'Modo oscuro' : 'Modo claro'}
        className="vidrio-pildora absolute top-4 right-4 z-20 w-11 h-11 rounded-full flex items-center justify-center text-zinc-200 hover:text-white active:scale-90 transition-transform">
        {tema === 'claro' ? <IconoLuna className="w-5 h-5" /> : <IconoSol className="w-5 h-5" />}
      </button>

      <div className="relative z-10 w-full flex flex-col items-center">
        <header className="entrar max-w-md w-full mb-8 text-center flex flex-col items-center">
          <div className="relative mb-8 mt-2">
            <div className="absolute inset-0 -m-6 rounded-full bg-red-600/25 blur-3xl" aria-hidden="true" />
            <Logo3D navidad={navidad} />
          </div>
          <div className="franja-barbero w-24 mb-4" aria-hidden="true" />
          {navidad && <SaludoNavidad />}
          <p className="text-zinc-300 uppercase text-xs tracking-[0.35em] font-semibold mb-4">Reserva tu estilo</p>
          {!MODO_EMERGENCIA && <EstadoBarberia />}
        </header>

        {MODO_EMERGENCIA ? (
          <div className="entrar-zoom max-w-md w-full bg-red-950/40 border border-red-500/30 p-8 rounded-2xl shadow-2xl mb-10 text-center backdrop-blur-md">
            <div className="w-16 h-16 bg-red-900/50 rounded-full flex items-center justify-center mx-auto mb-4 border border-red-500/50">
              <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-400"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
            </div>
            <h2 className="text-xl font-bold text-white mb-3">Aviso Importante</h2>
            <p className="text-zinc-300 text-sm leading-relaxed mb-2">
              Por motivos de fuerza mayor (salud), la barbería permanecerá <span className="font-bold text-red-400">cerrada hasta nuevo aviso</span>.
            </p>
            <p className="text-zinc-400 text-xs mt-4">Agradecemos tu comprensión. Nos vemos pronto.</p>
          </div>
        ) : (
          <div className="max-w-md w-full space-y-4 mb-10">
            {/* ======================= PASO 1: SERVICIO ======================= */}
            <section ref={paso1Ref} className="entrar scroll-mt-4 vidrio-liquido p-5 rounded-[2rem]" style={{ '--i': 2 } as React.CSSProperties}>
              <div className="flex items-center gap-2.5 mb-4">
                <NumeroPaso n={1} activo={!servicio} />
                <h2 className="text-sm font-bold text-zinc-200 uppercase tracking-wider">¿Qué te vas a hacer?</h2>
              </div>

              {servicio ? (
                <div className="entrar-zoom vidrio-suave flex items-center gap-3 p-2 pr-3 rounded-2xl ring-1 ring-red-500/25">
                  {servicio.fotos[0] ? (
                    <img src={servicio.fotos[0]} alt="" className="w-14 h-14 rounded-xl object-cover flex-shrink-0" />
                  ) : (
                    <span className="w-14 h-14 rounded-xl bg-zinc-800 text-zinc-300 flex items-center justify-center flex-shrink-0"><IconoServicio tipo={servicio.icono} className="w-7 h-7" /></span>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-bold leading-tight">{servicio.nombre}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">{formatearDuracion(servicio.duracion)} · {formatearPrecio(servicio.precio)}</p>
                  </div>
                  <button type="button" onClick={cambiarServicio} className="text-xs font-bold text-red-400 hover:text-red-300 px-3 py-2 rounded-lg hover:bg-zinc-800 transition-colors">Cambiar</button>
                </div>
              ) : (
                <div className="space-y-5">
                  {CATEGORIAS.map(cat => {
                    const lista = SERVICIOS.filter(s => s.categoria === cat.id);
                    const conFoto = lista.filter(s => s.fotos.length > 0);
                    const sinFoto = lista.filter(s => s.fotos.length === 0);
                    if (lista.length === 0) return null;
                    return (
                      <div key={cat.id}>
                        <p className="flex items-center gap-2 text-[11px] font-bold text-zinc-400 uppercase tracking-[0.2em] mb-2.5 ml-1"><span className="w-3 h-px bg-red-500" />{cat.titulo}</p>
                        {conFoto.length > 0 && (
                          <div className="grid grid-cols-2 gap-3">
                            {conFoto.map((s, i) => tarjetaFoto(s, i))}
                          </div>
                        )}
                        {sinFoto.length > 0 && (
                          <div className={`space-y-2 ${conFoto.length > 0 ? 'mt-3' : ''}`}>
                            {sinFoto.map((s, i) => filaServicio(s, conFoto.length + i))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ======================= CLIENTES DESTACADOS ======================= */}
            {!servicio && <ClientesDestacados lista={destacados} onVisible={pedirDestacados} onVer={verDestacado} />}

            {/* ======================= PASO 2: DÍA Y HORA ======================= */}
            {servicio && (
              <section ref={paso2Ref} className="entrar scroll-mt-4 vidrio-liquido p-5 rounded-[2rem]">
                <div className="flex items-center gap-2.5 mb-4">
                  <NumeroPaso n={2} activo />
                  <h2 className="text-sm font-bold text-zinc-200 uppercase tracking-wider">Elige día y hora</h2>
                  <button type="button" onClick={cambiarServicio}
                    className="vidrio-pildora ml-auto inline-flex items-center gap-1 text-xs font-bold text-zinc-200 pl-2 pr-3 py-2 rounded-full hover:text-white transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="m15 18-6-6 6-6" /></svg> Regresar
                  </button>
                </div>

                {/* Barra de días */}
                <div className="-mx-5 px-5 flex gap-2 overflow-x-auto pb-2 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {dias.map((d, i) => {
                    const bloqueado = FECHAS_BLOQUEADAS.includes(d);
                    const activo = d === date;
                    const etiqueta = d === hoy ? 'Hoy' : d === sumarDias(hoy, 1) ? 'Mañana' : DIAS_CORTOS[diaDeSemana(d)];
                    const [, mes, dia] = d.split('-');
                    return (
                      <button key={d + i} type="button" disabled={bloqueado} onClick={() => { setDate(d); setHoraSel(null); }}
                        className={`snap-start flex-shrink-0 w-[4.25rem] py-2.5 rounded-2xl border text-center transition-all touch-manipulation
                          ${activo ? 'tema-fijo bg-red-600 border-red-500 text-white shadow-lg shadow-red-600/30'
                            : bloqueado ? 'bg-zinc-950/30 border-zinc-900 text-zinc-700 cursor-not-allowed line-through'
                              : 'vidrio-suave text-zinc-300 hover:border-red-500/40'}`}>
                        <span className={`block text-[10px] font-bold uppercase ${activo ? 'text-red-100' : 'text-zinc-500'}`}>{etiqueta}</span>
                        <span className="block text-lg font-black leading-tight">{Number(dia)}</span>
                        <span className={`block text-[10px] ${activo ? 'text-red-100' : 'text-zinc-500'}`}>{MESES_CORTOS[Number(mes) - 1]}</span>
                      </button>
                    );
                  })}
                </div>

                {!FECHA_UNICA && (
                  <label className="flex items-center justify-end gap-2 text-[11px] text-zinc-500 mt-1 mb-4">
                    ¿Otra fecha?
                    <input type="date" value={date} min={hoy}
                      onChange={(e) => { if (e.target.value) { setDate(e.target.value); setHoraSel(null); } }}
                      className="vidrio-suave text-zinc-300 rounded-lg px-2 py-1 text-xs outline-none focus:border-red-700/80" />
                  </label>
                )}

                <p className="text-sm text-zinc-300 font-semibold mb-3">{formatearFechaLarga(date)}</p>
                {especialHoy && !isDiaBloqueado && (
                  <p className="entrar-zoom vidrio-suave rounded-xl px-3 py-2 mb-3 text-xs text-zinc-300">
                    <span className="font-bold text-amber-300">Horario especial · {especialHoy.nombre}:</span>{' '}
                    {textoHorario(especialHoy.abre, especialHoy.cierra)}{especialHoy.almuerzo ? ' (almuerzo de 1:00 a 2:00 PM)' : ''}
                  </p>
                )}

                {isDiaBloqueado ? (
                  <div className="entrar-zoom vidrio-suave p-6 rounded-2xl text-center">
                    <h3 className="text-base font-bold text-white mb-2 tracking-wide">Fecha no disponible</h3>
                    {motivos[date] && <p className="text-red-300 text-sm font-semibold mb-2">{motivos[date]}</p>}
                    <p className="text-zinc-400 text-sm leading-relaxed">
                      Estimado cliente, este día nos encontraremos fuera de servicio. Te invitamos a seleccionar una fecha diferente para agendar tu corte. ¡Agradecemos tu preferencia!
                    </p>
                  </div>
                ) : loading ? (
                  <div className="py-10 text-center text-sm text-red-400/80 animate-pulse font-medium">Buscando horarios...</div>
                ) : errorCarga ? (
                  <div className="entrar-zoom vidrio-suave p-6 rounded-2xl text-center ring-1 ring-amber-500/25">
                    <h3 className="text-base font-bold text-white mb-2">No pudimos cargar los horarios</h3>
                    <p className="text-zinc-400 text-sm leading-relaxed mb-4">
                      Vuelve a intentarlo en un momento, o escríbele a {NOMBRE_BARBERO} y te agenda directo.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 justify-center">
                      <button type="button" onClick={() => setRecarga(r => r + 1)}
                        className="vidrio-pildora text-sm font-bold text-white px-4 py-2.5 rounded-xl active:scale-95 transition-transform">Reintentar</button>
                      <a href={`https://api.whatsapp.com/send?phone=${NUMERO_BARBERO}&text=${encodeURIComponent(`Hola, quiero agendar *${servicio.nombre}* para el ${formatearFechaLarga(date).toLowerCase()}. ¿Qué horarios tienes? 💈`)}`}
                        target="_blank" rel="noopener noreferrer"
                        className="tema-fijo text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 rounded-lg transition-colors">Reservar por WhatsApp</a>
                    </div>
                  </div>
                ) : grupos.length === 0 ? (
                  <div className="entrar-zoom vidrio-suave p-6 rounded-2xl text-center">
                    <h3 className="text-base font-bold text-white mb-2">Sin horarios este día</h3>
                    <p className="text-zinc-400 text-sm leading-relaxed mb-4">
                      Ya no queda espacio para un servicio de {formatearDuracion(servicio.duracion)} {date === hoy ? 'hoy' : 'en esta fecha'}.
                    </p>
                    {!FECHA_UNICA && (
                      <button type="button" onClick={() => { setDate(sumarDias(date, 1)); setHoraSel(null); }}
                        className="vidrio-pildora text-sm font-bold text-white px-4 py-2.5 rounded-xl active:scale-95 transition-transform">Ver el día siguiente →</button>
                    )}
                  </div>
                ) : (
                  <div key={date} className="space-y-4">
                    {grupos.map((g, i) => (
                      <div key={g.titulo} className="entrar" style={{ '--i': i } as React.CSSProperties}>
                        <div className="flex items-center gap-2 mb-2 ml-1">
                          <p className={`text-[11px] font-bold uppercase tracking-[0.2em] ${g.noche ? 'text-amber-500/90' : 'text-zinc-500'}`}>{g.titulo}</p>
                          {g.noche && <span className="flex items-center gap-1 text-[10px] text-amber-400/80"><IconoLuna className="w-3 h-3" /> con recargo</span>}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {g.horas.map(h => (
                            <button key={h} type="button" onClick={() => setHoraSel(h)}
                              className={`py-3 rounded-xl text-sm font-bold border transition-all active:scale-95 touch-manipulation
                                ${g.noche
                                  ? 'bg-amber-900/10 text-amber-100/90 border-amber-700/30 hover:bg-amber-800/40 hover:border-amber-500/50'
                                  : 'vidrio-suave text-gray-200 hover:bg-red-600/15 hover:border-red-500/50 hover:text-white'}`}>
                              {aTextoBonito(h)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                    <p className="text-[11px] text-zinc-500 text-center pt-1">
                      Solo ves las horas en las que cabe tu {servicio.nombre.toLowerCase()} ({formatearDuracion(servicio.duracion)}).
                    </p>
                  </div>
                )}

                <button type="button" onClick={cambiarServicio}
                  className="vidrio-pildora mt-5 w-full inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl text-sm font-bold text-zinc-300 hover:text-white transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="m15 18-6-6 6-6" /></svg> Regresar a los servicios
                </button>
              </section>
            )}
          </div>
        )}

        <div className="entrar w-full max-w-xs flex flex-col items-center mb-8" style={{ '--i': 4 } as React.CSSProperties}>
          <div className="flex items-center w-full gap-4 mb-5 opacity-60">
            <div className="h-px bg-gradient-to-r from-transparent via-zinc-500 to-transparent flex-1"></div>
            <span className="text-[10px] text-zinc-400 font-bold tracking-[0.3em] uppercase whitespace-nowrap">Síguenos</span>
            <div className="h-px bg-gradient-to-r from-transparent via-zinc-500 to-transparent flex-1"></div>
          </div>
          <div className="vidrio-pildora flex gap-8 px-6 py-4 rounded-full">
            <a href="https://www.facebook.com/share/1C43CofA7q/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-blue-400 transition-all transform hover:scale-110 hover:-translate-y-1 duration-300"><svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /></svg></a>
            <a href="https://www.instagram.com/josstyle_30dc/" target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-pink-400 transition-all transform hover:scale-110 hover:-translate-y-1 duration-300"><svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="20" x="2" y="2" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" x2="17.51" y1="6.5" y2="6.5" /></svg></a>
            <a href="https://www.tiktok.com/@josue_barber_502" target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-white transition-all transform hover:scale-110 hover:-translate-y-1 duration-300"><svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" /></svg></a>
          </div>
        </div>

        {/* PIE DE PÁGINA */}
        <p className="entrar text-xs text-zinc-500/80 mb-8 text-center leading-relaxed font-medium tracking-wide" style={{ '--i': 5 } as React.CSSProperties}>
          {especialProximo && (
            <span className="block mb-3 text-amber-300/90 font-semibold">
              Horario especial {especialProximo.nombre}: {textoHorario(especialProximo.abre, especialProximo.cierra)}
              <span className="block font-normal opacity-80">
                {especialProximo.desde === especialProximo.hasta
                  ? formatearFechaLarga(especialProximo.desde)
                  : `Del ${formatearFechaLarga(especialProximo.desde).replace(/^\S+\s/, '')} al ${formatearFechaLarga(especialProximo.hasta).replace(/^\S+\s/, '')}`}
              </span>
            </span>
          )}
          Horario de Almuerzo: 1:00 PM - 2:00 PM
          <br />
          <span className="opacity-70">Cerramos a medianoche (Domingos hasta las 5:30 PM).</span>
          <br />
          <a href="/admin" className="inline-block mt-4 text-[10px] text-zinc-700 hover:text-zinc-500 transition-colors">Admin</a>
        </p>

        {/* CRÉDITOS Y VERSIÓN */}
        <footer className="entrar mb-8 text-center text-[11px] text-zinc-600 leading-relaxed" style={{ '--i': 6 } as React.CSSProperties}>
          <p>
            Desarrollado por{' '}
            <a href={enlaceCreditos('página de reservas')} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-zinc-400 hover:text-emerald-400 transition-colors">
              {CREDITOS.nombre}
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-3 h-3" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /></svg>
              <span className="sr-only">(WhatsApp)</span>
            </a>
          </p>
          <p className="text-[10px] text-zinc-700 mt-0.5 tabular-nums">{VERSION} · {FECHA_VERSION}</p>
        </footer>
      </div>

      {/* ======================= GALERÍA DE FOTOS ======================= */}
      {galeria && (
        <div className="aparecer fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-md" onClick={cerrarFotos}>
          <div className="entrar-zoom vidrio-liquido vidrio-solido w-full max-w-sm rounded-[2rem] p-3" onClick={(e) => e.stopPropagation()}>
            <div className="tema-fijo relative rounded-[1.4rem] overflow-hidden bg-zinc-900">
              <img src={galeria.servicio.fotos[galeria.idx]} alt={galeria.servicio.nombre} className="w-full aspect-[4/5] object-cover" />
              <button type="button" onClick={cerrarFotos} aria-label="Cerrar" className="vidrio-pildora absolute top-3 right-3 w-10 h-10 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
              </button>
              {galeria.servicio.fotos.length > 1 && (
                <>
                  <button type="button" aria-label="Anterior" onClick={() => setGaleria(g => g && { ...g, idx: (g.idx - 1 + g.servicio.fotos.length) % g.servicio.fotos.length })} className="vidrio-pildora absolute left-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full text-white text-2xl leading-none active:scale-90 transition-transform">‹</button>
                  <button type="button" aria-label="Siguiente" onClick={() => setGaleria(g => g && { ...g, idx: (g.idx + 1) % g.servicio.fotos.length })} className="vidrio-pildora absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full text-white text-2xl leading-none active:scale-90 transition-transform">›</button>
                  <div className="vidrio-pildora absolute bottom-3 left-1/2 -translate-x-1/2 flex justify-center gap-1.5 px-2.5 py-1.5 rounded-full">
                    {galeria.servicio.fotos.map((_, i) => <span key={i} className={`h-1.5 rounded-full transition-all ${i === galeria.idx ? 'w-4 bg-white' : 'w-1.5 bg-white/45'}`} />)}
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 px-2 mt-3.5">
              <div className="min-w-0">
                <p className="text-white font-black text-lg leading-tight">{galeria.servicio.nombre}</p>
                <p className="text-sm text-zinc-400">{formatearDuracion(galeria.servicio.duracion)}</p>
              </div>
              <span className={`tema-fijo flex-shrink-0 text-sm px-3 py-1 rounded-full ${galeria.servicio.precio != null ? 'bg-red-600 text-white font-black' : 'bg-zinc-800 text-zinc-300'}`}>{formatearPrecio(galeria.servicio.precio)}</span>
            </div>
            <div className="flex gap-2.5 mt-4">
              <button type="button" onClick={cerrarFotos}
                className="vidrio-suave flex-1 inline-flex items-center justify-center gap-1.5 py-3.5 rounded-2xl font-bold text-sm text-zinc-200 hover:text-white active:scale-95 transition-all">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="m15 18-6-6 6-6" /></svg> Regresar
              </button>
              <button type="button" onClick={() => elegirServicio(galeria.servicio)}
                className="flex-[1.4] boton-brillo tema-fijo bg-gradient-to-r from-red-700 to-red-600 text-white font-black uppercase text-xs tracking-wider py-3.5 rounded-2xl shadow-lg shadow-red-600/30 active:scale-95">
                Elegir este servicio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================= CLIENTE DESTACADO EN GRANDE ======================= */}
      {destacado != null && DESTACADOS[destacado] && (() => {
        const d = DESTACADOS[destacado];
        const total = DESTACADOS.length;
        const mover = (paso: number) => setDestacado(i => i == null ? i : (i + paso + total) % total);
        return (
          <div className="aparecer fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-md" onClick={cerrarDestacado}>
            <div className="entrar-zoom vidrio-liquido vidrio-solido w-full max-w-sm rounded-[2rem] p-3" onClick={(e) => e.stopPropagation()}>
              <div className="tema-fijo relative rounded-[1.4rem] overflow-hidden bg-zinc-900">
                <img src={d.foto} alt={d.nombre} className="w-full aspect-[4/5] object-cover" />
                <button type="button" onClick={cerrarDestacado} aria-label="Cerrar" className="vidrio-pildora absolute top-3 right-3 w-10 h-10 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
                </button>
                {total > 1 && (
                  <>
                    <button type="button" aria-label="Anterior" onClick={() => mover(-1)} className="vidrio-pildora absolute left-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full text-white text-2xl leading-none active:scale-90 transition-transform">‹</button>
                    <button type="button" aria-label="Siguiente" onClick={() => mover(1)} className="vidrio-pildora absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full text-white text-2xl leading-none active:scale-90 transition-transform">›</button>
                    <div className="vidrio-pildora absolute bottom-3 left-1/2 -translate-x-1/2 flex justify-center gap-1.5 px-2.5 py-1.5 rounded-full">
                      {DESTACADOS.map((x, i) => <span key={x.id} className={`h-1.5 rounded-full transition-all ${i === destacado ? 'w-4 bg-white' : 'w-1.5 bg-white/45'}`} />)}
                    </div>
                  </>
                )}
              </div>
              <div className="px-2 mt-3.5">
                <p className="text-white font-black text-lg leading-tight">{d.nombre}</p>
                {d.detalle && <p className="text-sm text-zinc-400">{d.detalle}</p>}
              </div>
              <div className="flex gap-2.5 mt-4">
                <button type="button" onClick={cerrarDestacado}
                  className="vidrio-suave flex-1 inline-flex items-center justify-center gap-1.5 py-3.5 rounded-2xl font-bold text-sm text-zinc-200 hover:text-white active:scale-95 transition-all">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><path d="m15 18-6-6 6-6" /></svg> Regresar
                </button>
                {d.instagram && (
                  <a href={`https://www.instagram.com/${d.instagram}/`} target="_blank" rel="noopener noreferrer"
                    className="tema-fijo flex-[1.4] inline-flex items-center justify-center gap-2 py-3.5 rounded-2xl font-bold text-sm text-white bg-gradient-to-r from-fuchsia-600 via-pink-600 to-amber-500 shadow-lg shadow-pink-900/30 active:scale-95 transition-transform">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><rect width="20" height="20" x="2" y="2" rx="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" /><line x1="17.5" x2="17.51" y1="6.5" y2="6.5" /></svg>
                    @{d.instagram}
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======================= PASO 3: CONFIRMAR ======================= */}
      {servicio && horaSel != null && (
        <div className="aparecer fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-md">
          <div className="subir-hoja vidrio-liquido vidrio-solido w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-[2rem] p-6" onClick={(e) => e.stopPropagation()}>
            <button onClick={cerrarModal} aria-label="Cerrar" className="vidrio-suave absolute top-4 right-4 text-zinc-400 hover:text-white p-2 rounded-full transition-colors"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg></button>

            <div className="flex items-center gap-2.5 mb-4">
              <NumeroPaso n={3} activo />
              <h3 className="text-xl font-bold text-white tracking-tight">Confirma tu cita</h3>
            </div>

            {/* Resumen */}
            <div className="vidrio-suave rounded-2xl divide-y divide-white/10 mb-5 text-sm">
              <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-zinc-500">Servicio</span><span className="text-white font-bold text-right">{servicio.nombre}</span></div>
              <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-zinc-500">Día</span><span className="text-white font-bold text-right">{formatearFechaLarga(date)}</span></div>
              <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-zinc-500">Hora</span><span className="text-right"><span className="text-red-500 font-black">{aTextoBonito(horaSel)}</span><span className="block text-[11px] text-zinc-500">termina aprox. {aTextoBonito(horaSel + servicio.duracion)}</span></span></div>
              <div className="flex justify-between gap-3 px-4 py-2.5"><span className="text-zinc-500">Precio</span><span className="text-white font-bold text-right">{formatearPrecio(servicio.precio)}{aplicaRecargo && <span className="text-amber-400"> + recargo</span>}</span></div>
            </div>

            {aplicaRecargo && (
              <div className="mb-5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] flex items-start gap-3">
                <IconoLuna className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-amber-400 text-[11px] font-black uppercase tracking-widest mb-1">Cargo Nocturno</p>
                  <p className="text-amber-200/70 text-xs leading-relaxed">Las citas agendadas a partir de las 8:00 PM tienen un recargo adicional por horario especial.</p>
                </div>
              </div>
            )}

            <form onSubmit={handleBooking} className="space-y-4">
              <p className="text-xs text-zinc-400 leading-relaxed -mt-1">
                Al confirmar se abrirá <b className="text-emerald-400">WhatsApp</b> con tu reserva: <b className="text-zinc-200">envía ese mensaje</b> para que {NOMBRE_BARBERO} la confirme. Si no lo envías, la hora se libera en {TIEMPO_PARA_CONFIRMAR}.
              </p>
              <div className="space-y-2 group">
                <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider group-focus-within:text-red-500/80 transition-colors ml-1">Tu Nombre</label>
                <input type="text" placeholder="Ej: Josué del Cid" required autoComplete="name" value={name} onChange={e => setName(e.target.value)} className="vidrio-suave w-full text-white rounded-2xl p-4 text-base focus:border-red-600/80 focus:ring-2 focus:ring-red-900/20 outline-none transition-all placeholder:text-zinc-600/50" />
              </div>
              <div className="space-y-2 group">
                <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider group-focus-within:text-red-500/80 transition-colors ml-1">Tu Teléfono</label>
                <input type="tel" inputMode="numeric" autoComplete="tel" placeholder="Ej: 5555-5555" required value={phone} onChange={e => setPhone(e.target.value)} className="vidrio-suave w-full text-white rounded-2xl p-4 text-base focus:border-red-600/80 focus:ring-2 focus:ring-red-900/20 outline-none transition-all placeholder:text-zinc-600/50" />
                {phone && !telefonoValido && <p className="text-[11px] text-amber-400/90 ml-1">El número debe tener 8 dígitos.</p>}
              </div>

              {/* Forma de pago */}
              <fieldset className="space-y-2">
                <legend className="text-xs font-bold text-zinc-500 uppercase tracking-wider ml-1 mb-2">¿Cómo vas a pagar?</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([['efectivo', 'Efectivo', '💵'], ['transferencia', 'Transferencia', '📲']] as const).map(([id, txt, ico]) => (
                    <button key={id} type="button" aria-pressed={pago === id} onClick={() => setPago(id)}
                      className={`py-3 rounded-2xl text-sm font-bold border transition-all active:scale-95 ${pago === id ? 'tema-fijo bg-red-600 border-red-500 text-white shadow-lg shadow-red-600/25' : 'vidrio-suave text-zinc-300 hover:text-white'}`}>
                      <span aria-hidden="true" className="mr-1.5">{ico}</span>{txt}
                    </button>
                  ))}
                </div>
                {pago === 'transferencia' && (
                  <div className="entrar-zoom vidrio-suave rounded-2xl p-4 text-center">
                    <img src={qrPagoImg} alt={`Código QR para transferir a ${PAGO_QR.titular} por ${PAGO_QR.banco}`} width={398} height={553} loading="lazy"
                      className="mx-auto w-44 rounded-xl shadow-lg" />
                    <p className="text-xs text-zinc-300 mt-3 leading-relaxed">
                      Escanéalo con la app de tu banco: <b className="text-white">{PAGO_QR.titular}</b> · {PAGO_QR.banco}.
                      Puedes pagar antes o al llegar; manda el comprobante por WhatsApp.
                    </p>
                    <a href="/qr-pago.png" download="QR-pago-Josue-Barber.png"
                      className="vidrio-pildora inline-flex items-center gap-1.5 mt-3 px-4 py-2 rounded-full text-xs font-bold text-zinc-200 hover:text-white transition-colors">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="w-3.5 h-3.5" aria-hidden="true"><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>
                      Guardar QR
                    </a>
                  </div>
                )}
              </fieldset>
              <div className="pt-2 flex gap-3">
                <button type="button" onClick={cerrarModal} className="vidrio-suave flex-1 py-3.5 rounded-2xl font-bold text-sm text-zinc-300 hover:text-white transition-colors">Volver</button>
                <button type="submit" disabled={submitting} className={`flex-[2] py-3.5 rounded-xl font-black tracking-wider uppercase text-sm transition-all active:scale-95 ${submitting ? 'bg-zinc-800 text-zinc-500 cursor-wait' : 'boton-brillo tema-fijo bg-gradient-to-r from-red-700 to-red-600 text-white shadow-lg shadow-red-600/30 hover:from-red-600 hover:to-red-500'}`}>
                  {submitting ? 'Confirmando...' : 'Confirmar Reserva'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
