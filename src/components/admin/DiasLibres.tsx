// Ajustes → Días libres: el barbero bloquea días (o un rango, ej. vacaciones) sin tocar el código.
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { obtenerDiasLibres, guardarDiasLibres, type DiasLibres as Dias } from '../../services/config';
import { FECHAS_BLOQUEADAS } from '../../data/negocio';
import { fechaLocal, sumarDias, formatearFechaLarga } from '../../utils/horarios';
import { estadoDeCita, type Cita } from '../../services/citas';

const MAX_DIAS_RANGO = 60;

export default function DiasLibres({ citas, onCambio }: { citas: Cita[]; onCambio?: () => void }) {
  const hoy = fechaLocal();
  const [dias, setDias] = useState<Dias | null>(null);
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState('');
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { obtenerDiasLibres(true).then(setDias); }, []);

  const citasActivasEn = (fecha: string) =>
    citas.filter(c => c.fecha === fecha && ['confirmada', 'pendiente'].includes(estadoDeCita(c)) && c.tipo !== 'bloqueo').length;

  const guardar = async (nuevo: Dias, mensaje: string) => {
    setGuardando(true);
    try {
      await guardarDiasLibres(nuevo);
      setDias(await obtenerDiasLibres());
      toast.success(mensaje);
      onCambio?.();
    } catch {
      toast.error('No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  const agregar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dias || !desde) return;
    const fin = hasta && hasta > desde ? hasta : desde;
    const nuevas: string[] = [];
    for (let f = desde; f <= fin && nuevas.length < MAX_DIAS_RANGO; f = sumarDias(f, 1)) nuevas.push(f);
    const conCitas = nuevas.filter(f => citasActivasEn(f) > 0);
    if (conCitas.length && !confirm(
      `Ojo: ya hay citas el ${conCitas.map(f => formatearFechaLarga(f).toLowerCase()).join(', ')}.\n` +
      `Bloquear el día NO las cancela: tendrás que avisarles. ¿Bloquear de todos modos?`)) return;

    const motivos = { ...dias.motivos };
    if (motivo.trim()) nuevas.forEach(f => { motivos[f] = motivo.trim(); });
    guardar(
      { fechas: [...dias.fechas.filter(f => !FECHAS_BLOQUEADAS.includes(f)), ...nuevas], motivos },
      nuevas.length > 1 ? `${nuevas.length} días bloqueados` : 'Día bloqueado',
    );
    setHasta(''); setMotivo('');
  };

  const quitar = (fecha: string) => {
    if (!dias) return;
    guardar(
      { fechas: dias.fechas.filter(f => f !== fecha && !FECHAS_BLOQUEADAS.includes(f)), motivos: dias.motivos },
      'Día habilitado de nuevo',
    );
  };

  const proximos = (dias?.fechas ?? []).filter(f => f >= hoy);

  return (
    <section className="tarjeta-vidrio rounded-3xl p-5">
      <h2 className="text-lg font-black text-white">Días libres</h2>
      <p className="text-xs text-zinc-400 mt-1 mb-4">Los clientes no podrán reservar en estos días. Para vacaciones, elige también el "hasta".</p>

      <form onSubmit={agregar} className="grid grid-cols-2 gap-2 mb-5">
        <label className="text-[11px] text-zinc-400">Desde
          <input type="date" required min={hoy} value={desde} onChange={e => setDesde(e.target.value)}
            className="mt-1 w-full bg-zinc-950/60 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 [color-scheme:dark]" />
        </label>
        <label className="text-[11px] text-zinc-400">Hasta (opcional)
          <input type="date" min={desde || hoy} value={hasta} onChange={e => setHasta(e.target.value)}
            className="mt-1 w-full bg-zinc-950/60 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 [color-scheme:dark]" />
        </label>
        <input type="text" maxLength={60} placeholder="Motivo que verán los clientes (opcional): Vacaciones, Feriado..." value={motivo} onChange={e => setMotivo(e.target.value)}
          className="col-span-2 bg-zinc-950/60 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 placeholder:text-zinc-600" />
        <button type="submit" disabled={guardando || !dias}
          className="col-span-2 py-3 rounded-xl font-bold text-sm bg-red-700 text-white hover:bg-red-600 transition-colors disabled:opacity-60">
          {guardando ? 'Guardando...' : 'Bloquear'}
        </button>
      </form>

      {!dias ? (
        <p className="text-sm text-zinc-500 animate-pulse">Cargando...</p>
      ) : proximos.length === 0 ? (
        <p className="text-sm text-zinc-500 text-center py-3">No hay días libres próximos.</p>
      ) : (
        <ul className="space-y-2">
          {proximos.map(f => {
            const fijo = FECHAS_BLOQUEADAS.includes(f);
            const n = citasActivasEn(f);
            return (
              <li key={f} className="flex items-center gap-3 p-3 rounded-2xl bg-zinc-950/50 border border-white/5">
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-white">{formatearFechaLarga(f)}</span>
                  <span className="block text-[11px] text-zinc-500">
                    {dias.motivos[f] ?? 'Sin motivo'}
                    {n > 0 && <span className="text-amber-400"> · {n} {n === 1 ? 'cita' : 'citas'} sin cancelar</span>}
                  </span>
                </span>
                {fijo ? (
                  <span className="text-[10px] text-zinc-500" title="Está escrito en src/data/negocio.ts">fijo en el código</span>
                ) : (
                  <button onClick={() => quitar(f)} disabled={guardando}
                    className="text-xs font-bold text-zinc-300 px-3 py-2 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 transition-colors">Quitar</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
