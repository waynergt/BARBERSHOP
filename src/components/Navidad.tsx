// Detalles navideños minimalistas: nieve suave que cae detrás del vidrio y un saludo dorado.
// Solo se muestran en temporada (ver esNavidad en src/data/negocio.ts).

// Copos con posición, tamaño y ritmo distintos (fijos, para que no cambien en cada carga)
const COPOS = Array.from({ length: 28 }, (_, i) => {
  const r = (n: number) => ((i * 9301 + n * 49297) % 233280) / 233280; // números "al azar" pero fijos
  return {
    x: Math.round(r(1) * 100),
    tam: 2 + Math.round(r(2) * 4),
    dur: 11 + Math.round(r(3) * 12),
    retraso: -Math.round(r(4) * 20),
    vaiven: 10 + Math.round(r(5) * 30),
    opacidad: 0.35 + r(6) * 0.5,
  };
});

export function Nieve() {
  return (
    <div className="nieve" aria-hidden="true">
      {COPOS.map((c, i) => (
        <span key={i} className="copo" style={{
          left: `${c.x}%`, width: c.tam, height: c.tam,
          animationDuration: `${c.dur}s, ${c.dur / 3}s`, animationDelay: `${c.retraso}s, ${c.retraso}s`,
          '--vaiven': `${c.vaiven}px`, '--op': c.opacidad,
        } as React.CSSProperties} />
      ))}
    </div>
  );
}

const Estrella = ({ className = '' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path fill="currentColor" d="M12 2l1.9 6.6L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.4z" /></svg>
);

export function SaludoNavidad() {
  return (
    <p className="entrar vidrio-pildora inline-flex items-center gap-2 px-4 py-1.5 rounded-full mb-4" style={{ '--i': 1 } as React.CSSProperties}>
      <Estrella className="w-3 h-3 text-dorado destello" />
      <span className="texto-dorado text-[11px] font-black uppercase tracking-[0.3em]">Felices fiestas</span>
      <Estrella className="w-3 h-3 text-dorado destello [animation-delay:1.2s]" />
    </p>
  );
}
