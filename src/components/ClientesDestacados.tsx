// Galería de clientes destacados: tarjetas que se deslizan de lado. Al tocar una se abre grande.
// Las fotos se piden a Firebase (1 lectura) solo cuando el cliente baja hasta aquí.
import { useEffect, useRef } from 'react';
import type { Destacado } from '../data/destacados';

export default function ClientesDestacados({ lista, onVisible, onVer }: {
  lista: Destacado[] | null; onVisible: () => void; onVer: (i: number) => void;
}) {
  const marca = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (lista || !marca.current) return;
    if (!('IntersectionObserver' in window)) { onVisible(); return; }
    const obs = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { obs.disconnect(); onVisible(); } }, { rootMargin: '500px 0px' });
    obs.observe(marca.current);
    return () => obs.disconnect();
  }, [lista, onVisible]);

  if (!lista) return <div ref={marca} aria-hidden="true" className="h-px" />;
  if (lista.length === 0) return null;
  return (
    <section className="entrar vidrio-liquido p-5 rounded-[2rem]" style={{ '--i': 3 } as React.CSSProperties} aria-labelledby="titulo-destacados">
      <div className="flex items-end justify-between gap-3 mb-4">
        <div>
          <h2 id="titulo-destacados" className="text-sm font-bold text-zinc-200 uppercase tracking-wider">Clientes destacados</h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">Ellos ya pasaron por la silla</p>
        </div>
        {lista.length > 2 && <span className="text-[10px] text-zinc-500 flex-shrink-0">Desliza →</span>}
      </div>
      <div className="-mx-5 px-5 scroll-px-5 flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {lista.map((d, i) => (
          <button key={d.id} type="button" onClick={() => onVer(i)} aria-label={`Ver a ${d.nombre}`}
            className="tema-fijo group relative snap-start flex-shrink-0 w-[42%] sm:w-40 rounded-2xl overflow-hidden border border-white/10 text-left active:scale-[0.98] transition-transform touch-manipulation">
            <img src={d.foto} alt={d.nombre} loading="lazy" decoding="async"
              className="w-full aspect-[4/5] object-cover motion-safe:transition-transform motion-safe:duration-700 motion-safe:group-hover:scale-105" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pt-10 pb-2 px-2">
              <span className="vidrio-pildora block rounded-xl px-2.5 py-1.5">
                <span className="block text-white font-bold text-xs leading-tight truncate">{d.nombre}</span>
                {d.detalle && <span className="block text-[10px] text-zinc-300 truncate mt-0.5">{d.detalle}</span>}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
