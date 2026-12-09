// Logo en 3D: medallón metálico con grosor, el "JB" en relieve, un reflejo que lo cruza
// y un vaivén suave. Al tocarlo da una vuelta completa. Todo con CSS (no descarga nada extra).
import { useState } from 'react';
import logoImg from '../assets/logo.webp';

const CANTO = [2, 4, 6, 8, 10, 12];   // capas del grosor del medallón (px hacia atrás)
const RELIEVE = [2, 4, 6];           // capas del relieve del logo (px hacia adelante)

export default function Logo3D({ navidad = false }: { navidad?: boolean }) {
  const [girando, setGirando] = useState(false);
  return (
    <div className={`logo-3d ${girando ? 'girando' : ''}`} onClick={() => setGirando(true)}
      role="img" aria-label="Josué Barber Shop">
      <span className="logo-3d__sombra" aria-hidden="true" />
      <div className="logo-3d__giro" aria-hidden="true" onAnimationEnd={e => { if (e.animationName === 'logo-vuelta') setGirando(false); }}>
        {CANTO.map(z => <span key={z} className="logo-3d__capa logo-3d__canto" style={{ '--z': z } as React.CSSProperties} />)}
        <span className="logo-3d__capa logo-3d__cara" />
        {RELIEVE.map(z => (
          <img key={z} src={logoImg} alt="" className="logo-3d__img logo-3d__relieve" style={{ '--z': z } as React.CSSProperties} />
        ))}
        <img src={logoImg} alt="" width={160} height={153} fetchPriority="high" className="logo-3d__img logo-3d__frente" />
        <span className="logo-3d__brillo" />
        {navidad && (
          <svg viewBox="0 0 24 24" className="logo-3d__estrella"><path className="destello" style={{ transformOrigin: 'center', transformBox: 'fill-box' }} fill="currentColor" d="M12 2l1.9 6.6L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.4z" /></svg>
        )}
      </div>
    </div>
  );
}
