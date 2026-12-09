// =====================================================================
//  CLIENTES DESTACADOS (galería de la página principal)
//  Para agregar uno:
//   1. Pon su foto en src/assets/destacados/ (de preferencia .webp, vertical 4:5)
//   2. Impórtala abajo y agrégalo a la lista.
//  Si la lista está vacía, la sección no aparece.
//  Importante: publica solo fotos de clientes que dieron permiso.
// =====================================================================

export interface Destacado {
  id: string;
  nombre: string;
  detalle?: string;    // ej. "Futbolista · Comunicaciones"
  foto: string;
  instagram?: string;  // usuario sin @, ej. "josstyle_30dc"
}

import vidalImg from '../assets/destacados/vidal-montepeque.webp';
import destacado2Img from '../assets/destacados/destacado-2.webp';
import dosSantosImg from '../assets/destacados/dossantos.webp';

export const DESTACADOS: Destacado[] = [
  { id: 'vidal-montepeque', nombre: 'Vidal Montepeque', detalle: 'Alcalde Municipal de Taxisco, Santa Rosa', foto: vidalImg, instagram: 'vidalmontepeque' },
  { id: 'paolo-dantaz',     nombre: 'Paolo Dantaz', detalle: 'Jugador de Los Cremas', foto: destacado2Img },
  { id: 'dos-santos',       nombre: 'Dos Santos', detalle: 'Brasil 🇧🇷', foto: dosSantosImg, instagram: 'dossantos_f4.13' },
];
