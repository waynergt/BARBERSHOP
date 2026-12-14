// =====================================================================
//  HORARIO DE TRABAJO Y CÁLCULO DE HORAS DISPONIBLES
//  Todas las horas se manejan en "minutos desde medianoche" (ej. 9:00 AM = 540)
// =====================================================================

export interface Bloque { inicio: number; fin: number }

// Horario normal: mañana 9:00–1:00 PM, almuerzo 1:00–2:00 PM, tarde 2:00 PM–medianoche.
// Un servicio SIEMPRE debe terminar antes del almuerzo o antes del cierre.
const JORNADA_NORMAL: Bloque[] = [
  { inicio: 9 * 60, fin: 13 * 60 },
  { inicio: 14 * 60, fin: 24 * 60 },
];

// Domingo: igual en la mañana, pero la tarde cierra 5:30 PM (última cita de 30 min a las 5:00 PM, como antes).
const JORNADA_DOMINGO: Bloque[] = [
  { inicio: 9 * 60, fin: 13 * 60 },
  { inicio: 14 * 60, fin: 17 * 60 + 30 },
];

// Cada cuántos minutos se ofrecen horas de inicio (además de "justo al terminar la cita anterior").
const INTERVALO = 30;

// A partir de esta hora aplica el recargo nocturno.
export const INICIO_RECARGO = 20 * 60;

// Margen mínimo para reservar el mismo día (no se puede reservar algo que empieza en 15 min).
const MARGEN_HOY_MIN = 15;

// Si una cita vieja no tiene duración guardada, se asume esta.
export const DURACION_POR_DEFECTO = 30;

// ---------- Fechas (siempre en hora LOCAL del celular, no UTC) ----------
export const fechaLocal = (d: Date = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const sumarDias = (fecha: string, dias: number) => {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return fechaLocal(d);
};

export const diaDeSemana = (fecha: string) => new Date(`${fecha}T12:00:00`).getDay();

export const formatearFechaLarga = (fecha: string) => {
  const txt = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long' });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
};

// ---------- Horas ----------
export const aTexto = (min: number) => {
  const h24 = Math.floor(min / 60) % 24;
  const m = min % 60;
  const sufijo = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${sufijo}`;
};

/** "02:30 PM" -> 870 */
export const aMinutos = (texto: string) => {
  if (!texto) return 0;
  const [tiempo, mod] = texto.trim().split(' ');
  const [hRaw, m] = tiempo.split(':').map(Number);
  let h = hRaw;
  if (mod === 'PM' && h !== 12) h += 12;
  if (mod === 'AM' && h === 12) h = 0;
  return h * 60 + (m || 0);
};

/** Para mostrar al cliente: "8:00 PM" (sin el cero inicial) */
export const aTextoBonito = (min: number) => aTexto(min).replace(/^0/, '');

// ---------- Horarios especiales (Navidad, feriados...) ----------
// Los pone el barbero desde el panel (Ajustes → Horarios especiales) y se guardan en config/negocio.
// En esas fechas reemplazan al horario normal (también los domingos).
export interface HorarioEspecial {
  id: string;
  nombre: string;    // ej. "Navidad" (lo ven los clientes)
  desde: string;     // AAAA-MM-DD
  hasta: string;     // AAAA-MM-DD (incluido)
  abre: number;      // minutos desde medianoche (6:00 AM = 360)
  cierra: number;    // minutos desde medianoche (medianoche = 1440)
  almuerzo: boolean; // pausa de 1:00 a 2:00 PM
}

export const ALMUERZO = { inicio: 13 * 60, fin: 14 * 60 };

let especiales: HorarioEspecial[] = [];

/** La página y el panel lo llaman al leer config/negocio. */
export const establecerHorariosEspeciales = (lista: HorarioEspecial[]) => { especiales = lista; };

/** Horario especial que aplica en esa fecha (o undefined si es un día normal). */
export const especialDelDia = (fecha: string, lista: HorarioEspecial[] = especiales) =>
  lista.find(e => fecha >= e.desde && fecha <= e.hasta);

export const bloquesDeEspecial = (e: HorarioEspecial): Bloque[] =>
  e.almuerzo && e.abre < ALMUERZO.inicio && e.cierra > ALMUERZO.fin
    ? [{ inicio: e.abre, fin: ALMUERZO.inicio }, { inicio: ALMUERZO.fin, fin: e.cierra }]
    : [{ inicio: e.abre, fin: e.cierra }];

export const jornadaDelDia = (fecha: string): Bloque[] => {
  const e = especialDelDia(fecha);
  if (e) return bloquesDeEspecial(e);
  return diaDeSemana(fecha) === 0 ? JORNADA_DOMINGO : JORNADA_NORMAL;
};

/** "6:00 AM a medianoche" */
export const textoHorario = (abre: number, cierra: number) =>
  `${aTextoBonito(abre)} a ${cierra >= 24 * 60 ? 'medianoche' : aTextoBonito(cierra)}`;

/**
 * Calcula las horas de inicio en las que cabe un servicio de `duracion` minutos,
 * sin chocar con las citas ocupadas, sin meterse al almuerzo y sin pasar del cierre.
 */
export const calcularHorasDisponibles = (
  fecha: string,
  duracion: number,
  ocupadas: Bloque[],
  ahora: Date = new Date(),
): number[] => {
  const jornada = jornadaDelDia(fecha);
  const esHoy = fecha === fechaLocal(ahora);
  const minimo = esHoy ? ahora.getHours() * 60 + ahora.getMinutes() + MARGEN_HOY_MIN : -1;

  const candidatos = new Set<number>();
  for (const b of jornada) {
    for (let t = b.inicio; t < b.fin; t += INTERVALO) candidatos.add(t);
  }
  // Justo cuando termina otra cita, para no dejar huecos (ej. un corte de 20 min a las 9:00 → 9:20 libre)
  for (const o of ocupadas) candidatos.add(o.fin);

  const cabeEnJornada = (ini: number) => jornada.some(b => ini >= b.inicio && ini + duracion <= b.fin);
  const choca = (ini: number) => ocupadas.some(o => ini < o.fin && ini + duracion > o.inicio);

  return [...candidatos]
    .filter(t => t > minimo && cabeEnJornada(t) && !choca(t))
    .sort((a, b) => a - b);
};
