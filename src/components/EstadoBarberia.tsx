// =====================================================================
//  LETRERO EN VIVO DE LA BARBERÍA
//  Cambia según la hora: abierto (con el próximo espacio libre), últimas horas,
//  almuerzo, antes de abrir, cerrado o día bloqueado.
// =====================================================================
import { useEffect, useState } from 'react';
import { obtenerBloquesOcupados } from '../services/citas';
import { fechaLocal, type Bloque } from '../utils/horarios';
import { calcularEstado, type Tono } from '../utils/estado';
import { useDiasLibres } from '../hooks/useDiasLibres';

const ESTILOS: Record<Tono, { caja: string; titulo: string; poste: string }> = {
  abierto: { caja: 'border-emerald-500/25 bg-emerald-500/[0.07]', titulo: 'text-emerald-300', poste: 'poste-barbero' },
  aviso: { caja: 'border-amber-500/25 bg-amber-500/[0.07]', titulo: 'text-amber-300', poste: 'poste-barbero poste-apagado' },
  cerrado: { caja: 'border-zinc-700/60 bg-zinc-900/60', titulo: 'text-zinc-300', poste: 'poste-barbero poste-apagado' },
};

export default function EstadoBarberia({ bloquesHoy, className = '' }: { bloquesHoy?: Bloque[]; className?: string }) {
  const [leidos, setLeidos] = useState<Bloque[] | undefined>(undefined);
  const [, setTick] = useState(0);
  const bloques = bloquesHoy ?? leidos;
  const { fechas } = useDiasLibres();

  // Si no nos pasan las horas ocupadas, las buscamos (una sola lectura de la agenda de hoy)
  useEffect(() => {
    if (bloquesHoy) return;
    let cancelado = false;
    obtenerBloquesOcupados(fechaLocal())
      .then(b => { if (!cancelado) setLeidos(b); })
      .catch(() => { /* sin datos, el letrero muestra el horario normal */ });
    return () => { cancelado = true; };
  }, [bloquesHoy]);

  // Se recalcula cada minuto (la hora cambia aunque los datos no)
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  const estado = calcularEstado(bloques, new Date(), fechas);
  const e = ESTILOS[estado.tono];

  return (
    <div role="status" className={`inline-flex items-center gap-3 pl-3 pr-4 py-2 rounded-2xl border backdrop-blur-xl text-left shadow-[inset_0_1px_1px_rgb(255_255_255/0.15)] ${e.caja} ${className}`}>
      <span className={e.poste} aria-hidden="true" />
      <span className="leading-tight">
        <span className={`block text-[13px] font-black tracking-wide ${e.titulo}`}>{estado.titulo}</span>
        <span className="block text-[11px] text-zinc-400 mt-0.5">{estado.detalle}</span>
      </span>
    </div>
  );
}
