// =====================================================================
//  VERSIÓN DE LA PÁGINA Y CRÉDITOS
//  El número se cambia en package.json ("version") con cada actualización:
//    cambio grande → 3.0.0 · mejora nueva → 2.3.0 · arreglo pequeño → 2.2.1
//  La fecha se pone sola cuando se publica.
// =====================================================================
declare const __VERSION__: string;
declare const __FECHA_VERSION__: string;

export const VERSION = `v${__VERSION__}`;

export const FECHA_VERSION = new Date(__FECHA_VERSION__).toLocaleDateString('es-GT', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Guatemala',
});

// Quién hizo la página
export const CREDITOS = {
  nombre: 'Wayner López',
  whatsapp: '50244949966',
};

export const enlaceCreditos = (desde: string) =>
  `https://api.whatsapp.com/send?phone=${CREDITOS.whatsapp}&text=${encodeURIComponent(`Hola Wayner 👋, vi la página de Josué Barber Shop (${desde}).`)}`;
