// Ajustes → Números bloqueados: quien reserva para molestar ya no puede volver a reservar desde ese número.
import { useState } from 'react';
import { toast } from 'sonner';
import { bloquearNumero, desbloquearNumero, type NumeroBloqueado } from '../../services/bloqueados';

const formatoTel = (t: string) => t.replace(/(\d{4})(\d{4})/, '$1-$2');

export default function NumerosBloqueados({ numeros, onCambio }: { numeros: NumeroBloqueado[] | null; onCambio: () => void }) {
  const [telefono, setTelefono] = useState('');
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);

  const tel = telefono.replace(/\D/g, '');

  const agregar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tel.length !== 8) { toast.error('El número debe tener 8 dígitos'); return; }
    setGuardando(true);
    try {
      await bloquearNumero(tel, { motivo: motivo.trim() || undefined });
      toast.success(`${formatoTel(tel)} bloqueado`, { description: 'Ya no podrá reservar desde la web.' });
      setTelefono(''); setMotivo('');
      onCambio();
    } catch {
      toast.error('No se pudo bloquear');
    } finally {
      setGuardando(false);
    }
  };

  const quitar = async (n: NumeroBloqueado) => {
    setGuardando(true);
    try {
      await desbloquearNumero(n.telefono);
      toast.success(`${formatoTel(n.telefono)} desbloqueado`);
      onCambio();
    } catch {
      toast.error('No se pudo desbloquear');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="tarjeta-vidrio rounded-3xl p-5">
      <h2 className="text-lg font-black text-white">Números bloqueados</h2>
      <p className="text-xs text-zinc-400 mt-1 mb-4">Estos números no pueden reservar en la web. También puedes bloquear uno al rechazar una reserva.</p>

      <form onSubmit={agregar} className="grid grid-cols-[1fr_auto] gap-2 mb-5">
        <input type="tel" inputMode="numeric" placeholder="Número (8 dígitos)" value={telefono} onChange={e => setTelefono(e.target.value)}
          className="bg-zinc-950/60 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 placeholder:text-zinc-600" />
        <button type="submit" disabled={guardando}
          className="px-4 rounded-xl font-bold text-sm bg-red-700 text-white hover:bg-red-600 transition-colors disabled:opacity-60">Bloquear</button>
        <input type="text" maxLength={80} placeholder="Nota para ti (opcional): reservas falsas..." value={motivo} onChange={e => setMotivo(e.target.value)}
          className="col-span-2 bg-zinc-950/60 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 placeholder:text-zinc-600" />
      </form>

      {!numeros ? (
        <p className="text-sm text-zinc-500 animate-pulse">Cargando...</p>
      ) : numeros.length === 0 ? (
        <p className="text-sm text-zinc-500 text-center py-3">No hay números bloqueados.</p>
      ) : (
        <ul className="space-y-2">
          {numeros.map(n => (
            <li key={n.telefono} className="flex items-center gap-3 p-3 rounded-2xl bg-zinc-950/50 border border-white/5">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-white tabular-nums">{formatoTel(n.telefono)}{n.nombre && <span className="text-zinc-400 font-normal"> · {n.nombre}</span>}</span>
                <span className="block text-[11px] text-zinc-500 truncate">
                  {n.motivo ?? 'Sin nota'}{n.creadoEn && ` · desde ${n.creadoEn.toDate().toLocaleDateString('es-GT', { day: 'numeric', month: 'short' })}`}
                </span>
              </span>
              <button onClick={() => quitar(n)} disabled={guardando}
                className="text-xs font-bold text-zinc-300 px-3 py-2 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 transition-colors">Desbloquear</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
