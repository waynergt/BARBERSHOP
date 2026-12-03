// Panel → "+": agregar una cita a mano (cliente que llama o llega sin reservar)
// o bloquear un horario (ej. "salgo de 3 a 5").
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { crearCita, obtenerBloquesOcupados } from '../../services/citas';
import { SERVICIOS, formatearPrecio, formatearDuracion } from '../../data/servicios';
import {
  fechaLocal, aTexto, aTextoBonito, calcularHorasDisponibles, formatearFechaLarga, type Bloque,
} from '../../utils/horarios';

type Modo = 'cita' | 'bloqueo';

const deInputHora = (v: string) => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };
const aInputHora = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const campo = 'w-full bg-zinc-950/60 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 placeholder:text-zinc-600 [color-scheme:dark]';

export default function NuevaCita({ fechaInicial, onCerrar, onCreada }: { fechaInicial?: string; onCerrar: () => void; onCreada: () => void }) {
  const hoy = fechaLocal();
  const [modo, setModo] = useState<Modo>('cita');
  const [fecha, setFecha] = useState(fechaInicial ?? hoy);
  const [servicioId, setServicioId] = useState(SERVICIOS[0].id);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [hora, setHora] = useState<number | null>(null);
  const [horaManual, setHoraManual] = useState('');
  const [bloqueoDesde, setBloqueoDesde] = useState('15:00');
  const [bloqueoHasta, setBloqueoHasta] = useState('17:00');
  const [motivo, setMotivo] = useState('');
  const [ocupadas, setOcupadas] = useState<Bloque[] | null>(null);
  const [guardando, setGuardando] = useState(false);

  const servicio = SERVICIOS.find(s => s.id === servicioId)!;

  useEffect(() => {
    let cancelado = false;
    obtenerBloquesOcupados(fecha, { forzar: true }).then(b => { if (!cancelado) setOcupadas(b); }).catch(() => { if (!cancelado) setOcupadas([]); });
    return () => { cancelado = true; setOcupadas(null); };
  }, [fecha]);

  const libres = ocupadas ? calcularHorasDisponibles(fecha, servicio.duracion, ocupadas) : [];
  const inicioElegido = horaManual ? deInputHora(horaManual) : hora;
  const tel = telefono.replace(/\D/g, '');

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;

    let datos: Parameters<typeof crearCita>[0];
    if (modo === 'cita') {
      if (inicioElegido == null) { toast.error('Elige una hora'); return; }
      if (tel && tel.length !== 8) { toast.error('El teléfono debe tener 8 dígitos'); return; }
      datos = {
        clienteNombre: nombre.trim() || 'Cliente sin nombre', telefono: tel || undefined,
        fecha, hora: aTexto(inicioElegido), horaFin: aTexto(inicioElegido + servicio.duracion),
        servicioId: servicio.id, servicioNombre: servicio.nombre, duracion: servicio.duracion, precio: servicio.precio,
        tipo: 'cita', origen: 'panel',
      };
    } else {
      const ini = deInputHora(bloqueoDesde), fin = deInputHora(bloqueoHasta) || 24 * 60;
      if (fin <= ini) { toast.error('La hora final debe ser después de la inicial'); return; }
      datos = {
        clienteNombre: motivo.trim() || 'Horario bloqueado', fecha,
        hora: aTexto(ini), horaFin: aTexto(fin), duracion: fin - ini, precio: null,
        tipo: 'bloqueo', origen: 'panel',
      };
    }
    // Firestore no acepta campos "undefined"
    const limpio = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== undefined)) as typeof datos;

    setGuardando(true);
    try {
      try {
        await crearCita(limpio);
      } catch (err) {
        if (!(err instanceof Error && err.message === 'HORARIO_OCUPADO')) throw err;
        if (!confirm('Ese horario choca con otra cita. ¿Guardarla de todos modos?')) return;
        await crearCita(limpio, { forzar: true });
      }
      toast.success(modo === 'cita' ? 'Cita agregada' : 'Horario bloqueado', {
        description: `${formatearFechaLarga(fecha)} · ${aTextoBonito(modo === 'cita' ? inicioElegido! : deInputHora(bloqueoDesde))}`,
      });
      onCreada();
      onCerrar();
    } catch {
      toast.error('No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="aparecer fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/70 backdrop-blur-md" onClick={onCerrar}>
      <form onSubmit={guardar} onClick={e => e.stopPropagation()}
        className="subir-hoja w-full max-w-md max-h-[92dvh] overflow-y-auto bg-zinc-900/95 border border-white/10 rounded-3xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-black text-white">{modo === 'cita' ? 'Nueva cita' : 'Bloquear horario'}</h3>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="w-9 h-9 rounded-full bg-zinc-800 text-zinc-400 hover:text-white">✕</button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-zinc-950/60 border border-white/5" role="tablist">
          {(['cita', 'bloqueo'] as Modo[]).map(m => (
            <button key={m} type="button" role="tab" aria-selected={modo === m} onClick={() => setModo(m)}
              className={`py-2 rounded-lg text-sm font-bold transition-colors ${modo === m ? 'bg-red-700 text-white' : 'text-zinc-400 hover:text-white'}`}>
              {m === 'cita' ? 'Cliente' : 'Bloquear horario'}
            </button>
          ))}
        </div>

        <label className="block text-[11px] text-zinc-400">Día
          <input type="date" required value={fecha} min={hoy} onChange={e => { setFecha(e.target.value); setHora(null); }} className={`mt-1 ${campo}`} />
        </label>

        {modo === 'cita' ? (
          <>
            <label className="block text-[11px] text-zinc-400">Servicio
              <select value={servicioId} onChange={e => { setServicioId(e.target.value); setHora(null); }} className={`mt-1 ${campo}`}>
                {SERVICIOS.map(s => <option key={s.id} value={s.id}>{s.nombre} · {formatearDuracion(s.duracion)} · {formatearPrecio(s.precio)}</option>)}
              </select>
            </label>

            <div>
              <p className="text-[11px] text-zinc-400 mb-1.5">Hora libre</p>
              {ocupadas == null ? (
                <p className="text-xs text-zinc-500 animate-pulse py-2">Buscando horarios...</p>
              ) : libres.length === 0 ? (
                <p className="text-xs text-zinc-500 py-2">No quedan espacios para {formatearDuracion(servicio.duracion)} este día. Usa "otra hora".</p>
              ) : (
                <div className="grid grid-cols-4 gap-1.5 max-h-36 overflow-y-auto">
                  {libres.map(h => (
                    <button key={h} type="button" onClick={() => { setHora(h); setHoraManual(''); }}
                      className={`py-2 rounded-lg text-xs font-bold border transition-colors ${hora === h && !horaManual ? 'bg-red-700 border-red-500 text-white' : 'bg-zinc-950/50 border-white/5 text-zinc-300 hover:border-white/20'}`}>
                      {aTextoBonito(h)}
                    </button>
                  ))}
                </div>
              )}
              <label className="flex items-center justify-end gap-2 text-[11px] text-zinc-500 mt-2">Otra hora
                <input type="time" value={horaManual} onChange={e => setHoraManual(e.target.value)}
                  className="bg-zinc-950/60 border border-white/10 text-white rounded-lg px-2 py-1 text-xs outline-none focus:border-red-600 [color-scheme:dark]" />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] text-zinc-400">Nombre
                <input type="text" maxLength={60} value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej: Carlos" className={`mt-1 ${campo}`} />
              </label>
              <label className="block text-[11px] text-zinc-400">Teléfono (opcional)
                <input type="tel" inputMode="numeric" value={telefono} onChange={e => setTelefono(e.target.value)} placeholder="5555-5555" className={`mt-1 ${campo}`} />
              </label>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] text-zinc-400">Desde
                <input type="time" required value={bloqueoDesde} onChange={e => setBloqueoDesde(e.target.value)} className={`mt-1 ${campo}`} />
              </label>
              <label className="block text-[11px] text-zinc-400">Hasta
                <input type="time" required value={bloqueoHasta} onChange={e => setBloqueoHasta(e.target.value)} className={`mt-1 ${campo}`} />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[['Mañana', 9 * 60, 13 * 60], ['Tarde', 14 * 60, 20 * 60], ['Noche', 20 * 60, 24 * 60]].map(([t, a, b]) => (
                <button key={t} type="button" onClick={() => { setBloqueoDesde(aInputHora(a as number)); setBloqueoHasta(aInputHora(b as number)); }}
                  className="text-[11px] px-3 py-1.5 rounded-full bg-zinc-800/70 text-zinc-300 hover:bg-zinc-700">{t}</button>
              ))}
            </div>
            <label className="block text-[11px] text-zinc-400">Motivo (solo lo ves tú)
              <input type="text" maxLength={60} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej: Cita médica" className={`mt-1 ${campo}`} />
            </label>
            <p className="text-[11px] text-zinc-500">Los clientes no podrán reservar en ese horario. Las citas que ya existan no se tocan.</p>
          </>
        )}

        <button type="submit" disabled={guardando}
          className="boton-brillo w-full py-3.5 rounded-xl font-black uppercase tracking-wider text-sm bg-gradient-to-r from-red-700 to-red-600 text-white disabled:opacity-60">
          {guardando ? 'Guardando...' : modo === 'cita' ? 'Agregar cita' : 'Bloquear horario'}
        </button>
      </form>
    </div>
  );
}
