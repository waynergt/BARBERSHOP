// Ajustes → Horarios especiales: el barbero abre más temprano o cierra más tarde en ciertas fechas
// (Navidad, feriados, ferias...). En esas fechas reemplaza al horario normal, también los domingos.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { obtenerDiasLibres, guardarHorariosEspeciales } from '../../services/config';
import { fechaLocal, formatearFechaLarga, textoHorario, type HorarioEspecial } from '../../utils/horarios';

const campo = 'mt-1 w-full vidrio-suave text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 placeholder:text-zinc-600 [color-scheme:dark]';

const deInputHora = (v: string) => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };
const aInputHora = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const fechaCorta = (f: string) => formatearFechaLarga(f).replace(/^\S+\s/, ''); // "20 de diciembre"

/** Propuesta inicial en diciembre: horario navideño desde el 20. */
const sugerencia = (hoy: string) => {
  const anio = hoy.slice(0, 4);
  const navidad = hoy.slice(5, 7) === '12';
  return {
    nombre: navidad ? 'Navidad' : '',
    desde: navidad && hoy < `${anio}-12-20` ? `${anio}-12-20` : hoy,
    hasta: navidad ? `${anio}-12-31` : '',
    abre: '06:00',
    cierra: '00:00',
    almuerzo: true,
  };
};

export default function HorariosEspeciales({ onCambio }: { onCambio?: () => void }) {
  const hoy = fechaLocal();
  const [lista, setLista] = useState<HorarioEspecial[] | null>(null);
  const [form, setForm] = useState(() => sugerencia(hoy));
  const [editando, setEditando] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { obtenerDiasLibres(true).then(d => setLista(d.especiales)); }, []);

  const guardar = async (nueva: HorarioEspecial[], mensaje: string) => {
    setGuardando(true);
    try {
      await guardarHorariosEspeciales(nueva);
      setLista((await obtenerDiasLibres()).especiales);
      toast.success(mensaje);
      onCambio?.();
      return true;
    } catch {
      toast.error('No se pudo guardar');
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lista) return;
    const hasta = form.hasta && form.hasta >= form.desde ? form.hasta : form.desde;
    const abre = deInputHora(form.abre);
    const cierra = form.cierra === '00:00' ? 24 * 60 : deInputHora(form.cierra);
    if (cierra <= abre) { toast.error('La hora de cierre debe ser después de la de apertura'); return; }
    const otros = lista.filter(x => x.id !== editando);
    const choca = otros.find(x => form.desde <= x.hasta && hasta >= x.desde);
    if (choca) { toast.error(`Se cruza con "${choca.nombre || 'otro horario'}"`, { description: 'Cambia las fechas o quita el otro primero.' }); return; }
    const nuevo: HorarioEspecial = {
      id: editando ?? `${Date.now().toString(36)}`,
      nombre: form.nombre.trim() || 'Horario especial',
      desde: form.desde, hasta, abre, cierra, almuerzo: form.almuerzo,
    };
    if (await guardar([...otros, nuevo], editando ? 'Horario actualizado' : 'Horario especial guardado')) {
      setEditando(null);
      setForm({ ...sugerencia(hoy), nombre: '', hasta: '' });
    }
  };

  const editar = (x: HorarioEspecial) => {
    setEditando(x.id);
    setForm({ nombre: x.nombre, desde: x.desde, hasta: x.hasta, abre: aInputHora(x.abre), cierra: x.cierra >= 1440 ? '00:00' : aInputHora(x.cierra), almuerzo: x.almuerzo });
  };

  const quitar = (x: HorarioEspecial) => {
    if (!lista || !confirm(`¿Quitar el horario "${x.nombre}"? Esos días vuelven al horario normal.`)) return;
    guardar(lista.filter(y => y.id !== x.id), 'Horario quitado');
    if (editando === x.id) { setEditando(null); setForm({ ...sugerencia(hoy), nombre: '', hasta: '' }); }
  };

  const vigentes = (lista ?? []).filter(x => x.hasta >= hoy);

  return (
    <section className="tarjeta-vidrio rounded-3xl p-5">
      <h2 className="text-lg font-black text-white">Horarios especiales</h2>
      <p className="text-xs text-zinc-400 mt-1 mb-4">
        Para temporadas como Navidad: abre más temprano o cierra más tarde. En esas fechas los clientes ven y reservan con este horario
        (también los domingos). Después vuelve solo al horario normal.
      </p>

      <form onSubmit={enviar} className="grid grid-cols-2 gap-2 mb-5">
        <label className="col-span-2 text-[11px] text-zinc-400">Nombre que verán los clientes
          <input type="text" maxLength={40} placeholder="Ej: Navidad, Feria, Fin de año" value={form.nombre}
            onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} className={campo} />
        </label>
        <label className="text-[11px] text-zinc-400">Desde
          <input type="date" required min={editando ? undefined : hoy} value={form.desde} onChange={e => setForm(f => ({ ...f, desde: e.target.value }))} className={campo} />
        </label>
        <label className="text-[11px] text-zinc-400">Hasta
          <input type="date" min={form.desde || hoy} value={form.hasta} onChange={e => setForm(f => ({ ...f, hasta: e.target.value }))} className={campo} />
        </label>
        <label className="text-[11px] text-zinc-400">Abre
          <input type="time" required step={1800} value={form.abre} onChange={e => setForm(f => ({ ...f, abre: e.target.value }))} className={campo} />
        </label>
        <label className="text-[11px] text-zinc-400">Cierra
          <input type="time" required step={1800} value={form.cierra} onChange={e => setForm(f => ({ ...f, cierra: e.target.value }))} className={campo} />
        </label>
        <p className="col-span-2 -mt-1 text-[10px] text-zinc-500">Para cerrar a medianoche pon 12:00 AM.</p>
        <label className="col-span-2 flex items-center gap-2.5 text-sm text-zinc-300 py-1.5 cursor-pointer">
          <input type="checkbox" checked={form.almuerzo} onChange={e => setForm(f => ({ ...f, almuerzo: e.target.checked }))} className="w-4 h-4 accent-red-600" />
          Descanso de almuerzo de 1:00 a 2:00 PM
        </label>
        <div className="col-span-2 flex gap-2">
          {editando && (
            <button type="button" onClick={() => { setEditando(null); setForm({ ...sugerencia(hoy), nombre: '', hasta: '' }); }}
              className="flex-1 py-3 rounded-xl font-bold text-sm vidrio-suave text-zinc-300 hover:text-white transition-colors">Cancelar</button>
          )}
          <button type="submit" disabled={guardando || !lista}
            className="flex-[2] py-3 rounded-xl font-bold text-sm bg-red-700 text-white hover:bg-red-600 transition-colors disabled:opacity-60">
            {guardando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Agregar horario'}
          </button>
        </div>
      </form>

      {!lista ? (
        <p className="text-sm text-zinc-500 animate-pulse">Cargando...</p>
      ) : vigentes.length === 0 ? (
        <p className="text-sm text-zinc-500 text-center py-3">No hay horarios especiales. Se usa el horario normal.</p>
      ) : (
        <ul className="space-y-2">
          {vigentes.map(x => (
            <li key={x.id} className={`flex items-center gap-3 p-3 rounded-2xl vidrio-suave ${editando === x.id ? 'ring-1 ring-red-600' : ''}`}>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-white">
                  {x.nombre}
                  {x.desde <= hoy && <span className="ml-2 text-[10px] font-bold text-emerald-400 uppercase tracking-wide">Activo hoy</span>}
                </span>
                <span className="block text-[11px] text-zinc-400">
                  {x.desde === x.hasta ? fechaCorta(x.desde) : `${fechaCorta(x.desde)} al ${fechaCorta(x.hasta)}`}
                </span>
                <span className="block text-[11px] text-zinc-500">
                  {textoHorario(x.abre, x.cierra)}{x.almuerzo ? ' · almuerzo 1–2 PM' : ' · sin almuerzo'}
                </span>
              </span>
              <button onClick={() => editar(x)} disabled={guardando}
                className="text-xs font-bold text-zinc-300 px-3 py-2 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 transition-colors">Editar</button>
              <button onClick={() => quitar(x)} disabled={guardando}
                className="text-xs font-bold text-zinc-300 px-3 py-2 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 transition-colors">Quitar</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
