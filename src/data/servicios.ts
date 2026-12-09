// =====================================================================
//  CATÁLOGO DE SERVICIOS
//  Aquí se agregan, quitan o cambian servicios, precios, duraciones y fotos.
//  - duracion: en minutos (con esto se calculan los horarios disponibles)
//  - precio: en quetzales. Si aún no hay precio, pon null y se muestra "A consultar"
//  - fotos: imágenes dentro de src/assets/servicios (la primera es la portada)
// =====================================================================
import fadeImg from '../assets/servicios/fade.webp';
import taperFadeImg from '../assets/servicios/taper-fade.webp';
import mullet1Img from '../assets/servicios/mullet-1.webp';
import mullet2Img from '../assets/servicios/mullet-2.webp';
import mohicanoImg from '../assets/servicios/mohicano.webp';
import formalBarbaImg from '../assets/servicios/formal-barba.webp';
import fadeBarbaImg from '../assets/servicios/fade-barba.webp';
import fade2Img from '../assets/servicios/fade-2.webp';
import taperFade2Img from '../assets/servicios/taper-fade-2.webp';
import barbaImg from '../assets/servicios/barba.webp';
import cejasImg from '../assets/servicios/cejas.webp';

export type Categoria = 'cortes' | 'combos' | 'extras';

export interface Servicio {
  id: string;
  nombre: string;
  duracion: number;        // minutos
  precio: number | null;   // quetzales; null = precio a consultar
  categoria: Categoria;
  fotos: string[];
  icono?: 'tijeras' | 'barba' | 'ceja'; // se usa cuando no hay foto
}

export const CATEGORIAS: { id: Categoria; titulo: string }[] = [
  { id: 'cortes', titulo: 'Cortes' },
  { id: 'combos', titulo: 'Corte + barba' },
  { id: 'extras', titulo: 'Barba y cejas' },
];

export const SERVICIOS: Servicio[] = [
  { id: 'fade',          nombre: 'Fade',                  duracion: 50, precio: 50,   categoria: 'cortes', fotos: [fadeImg, fade2Img] },
  { id: 'taper-fade',    nombre: 'Taper Fade',            duracion: 40, precio: 40,   categoria: 'cortes', fotos: [taperFadeImg, taperFade2Img] },
  { id: 'mullet',        nombre: 'Mullet',                duracion: 40, precio: 35,   categoria: 'cortes', fotos: [mullet1Img, mullet2Img] },
  { id: 'mohicano',      nombre: 'Mohicano',              duracion: 50, precio: 50,   categoria: 'cortes', fotos: [mohicanoImg] },
  { id: 'corte-formal',  nombre: 'Corte formal',          duracion: 20, precio: null, categoria: 'cortes', fotos: [], icono: 'tijeras' },

  { id: 'formal-barba',  nombre: 'Corte formal + barba',  duracion: 40, precio: 50,   categoria: 'combos', fotos: [formalBarbaImg] },
  { id: 'fade-barba',    nombre: 'Fade + barba',          duracion: 60, precio: 60,   categoria: 'combos', fotos: [fadeBarbaImg] },

  { id: 'tallado-barba', nombre: 'Tallado de barba',      duracion: 30, precio: null, categoria: 'extras', fotos: [barbaImg], icono: 'barba' },
  { id: 'cejas',         nombre: 'Pigmentación de cejas', duracion: 30, precio: 50,   categoria: 'extras', fotos: [cejasImg], icono: 'ceja' },
];

export const formatearPrecio = (precio: number | null) =>
  precio == null ? 'A consultar' : `Q${precio}`;

export const formatearDuracion = (min: number) => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};
