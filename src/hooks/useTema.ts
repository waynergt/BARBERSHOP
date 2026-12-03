// Tema de la página pública: oscuro o claro.
// Por defecto sigue el modo del celular; si el cliente lo cambia con el botón, se recuerda.
// El atributo data-tema de <html> lo pone primero un script en index.html (así no parpadea al abrir).
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export type Tema = 'oscuro' | 'claro';
const CLAVE = 'jb-tema';
const COLOR_BARRA: Record<Tema, string> = { oscuro: '#09090b', claro: '#f4efea' };

const avisos = new Set<() => void>();
const leer = (): Tema => (document.documentElement.dataset.tema === 'claro' ? 'claro' : 'oscuro');

const aplicar = (tema: Tema) => {
  document.documentElement.dataset.tema = tema;
  if (!location.pathname.startsWith('/admin')) {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[tema]);
  }
  avisos.forEach(f => f());
};

// Si el cliente nunca eligió, se cambia solo cuando cambia el modo del celular
const sistema = window.matchMedia('(prefers-color-scheme: light)');
sistema.addEventListener('change', e => {
  let elegido: string | null = null;
  try { elegido = localStorage.getItem(CLAVE); } catch { /* modo privado */ }
  if (!elegido) aplicar(e.matches ? 'claro' : 'oscuro');
});

const suscribir = (f: () => void) => { avisos.add(f); return () => { avisos.delete(f); }; };

/** Cambia el tema con un círculo que se abre desde el punto tocado (si el navegador lo permite). */
export const cambiarTema = (origen?: { x: number; y: number }) => {
  const nuevo: Tema = leer() === 'claro' ? 'oscuro' : 'claro';
  try { localStorage.setItem(CLAVE, nuevo); } catch { /* modo privado */ }
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || quieto) { aplicar(nuevo); return; }
  const raiz = document.documentElement.style;
  if (origen) { raiz.setProperty('--tema-x', `${origen.x}px`); raiz.setProperty('--tema-y', `${origen.y}px`); }
  document.startViewTransition(() => flushSync(() => aplicar(nuevo)));
};

export const useTema = () => useSyncExternalStore(suscribir, leer);
