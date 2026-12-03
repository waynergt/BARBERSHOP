// =====================================================================
//  LÓGICA DEL LETRERO EN VIVO (qué decir según la hora y la agenda de hoy)
// =====================================================================
import { FECHAS_BLOQUEADAS as FECHAS_FIJAS, NOMBRE_BARBERO } from '../data/negocio';
import {
  fechaLocal, sumarDias, diaDeSemana, jornadaDelDia, aTextoBonito,
  calcularHorasDisponibles, INICIO_RECARGO, type Bloque,
} from './horarios';

// Duración que se usa para buscar "el próximo espacio libre" (el servicio más común)
const DURACION_REFERENCIA = 30;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

export type Tono = 'abierto' | 'aviso' | 'cerrado';
export interface Estado { tono: Tono; titulo: string; detalle: string }

const hastaTexto = (fin: number) => fin >= 24 * 60 ? 'medianoche' : `las ${aTextoBonito(fin)}`;

const proximaApertura = (hoy: string, FECHAS_BLOQUEADAS: string[]): string => {
  for (let i = 1; i <= 14; i++) {
    const d = sumarDias(hoy, i);
    if (FECHAS_BLOQUEADAS.includes(d)) continue;
    const cuando = i === 1 ? 'mañana' : `el ${DIAS[diaDeSemana(d)]}`;
    return `${cuando} a las ${aTextoBonito(jornadaDelDia(d)[0].inicio)}`;
  }
  return 'pronto';
};

/** bloquesHoy = horas ocupadas de hoy (si no se sabe aún, undefined) */
export const calcularEstado = (
  bloquesHoy?: Bloque[],
  ahora: Date = new Date(),
  FECHAS_BLOQUEADAS: string[] = FECHAS_FIJAS,
): Estado => {
  const hoy = fechaLocal(ahora);
  const min = ahora.getHours() * 60 + ahora.getMinutes();

  if (FECHAS_BLOQUEADAS.includes(hoy)) {
    return { tono: 'cerrado', titulo: 'Hoy no hay servicio', detalle: `Volvemos ${proximaApertura(hoy, FECHAS_BLOQUEADAS)}` };
  }

  const jornada = jornadaDelDia(hoy);
  const actual = jornada.find(b => min >= b.inicio && min < b.fin);
  const siguiente = jornada.find(b => b.inicio > min);
  const cierre = jornada[jornada.length - 1].fin;

  if (actual) {
    if (cierre - min <= 60) {
      return { tono: 'aviso', titulo: 'Últimos cortes del día', detalle: `Cerramos a ${hastaTexto(cierre)}` };
    }
    const libres = bloquesHoy ? calcularHorasDisponibles(hoy, DURACION_REFERENCIA, bloquesHoy, ahora) : null;
    if (libres && libres.length === 0) {
      return { tono: 'aviso', titulo: 'Agenda llena por hoy', detalle: `Aparta tu hora para ${proximaApertura(hoy, FECHAS_BLOQUEADAS)}` };
    }
    const nocturno = min >= INICIO_RECARGO;
    const proximo = libres?.[0];
    return {
      tono: 'abierto',
      titulo: nocturno ? 'Turno de noche activo' : 'La silla está lista',
      detalle: proximo != null
        ? `Próximo espacio: ${aTextoBonito(proximo)}${nocturno ? ' · con recargo' : ''}`
        : `Atendiendo hasta ${hastaTexto(actual.fin)}`,
    };
  }

  if (siguiente) {
    const yaTrabajoHoy = jornada.some(b => b.fin <= min);
    return yaTrabajoHoy
      ? { tono: 'aviso', titulo: `${NOMBRE_BARBERO} está almorzando`, detalle: `Regresa a las ${aTextoBonito(siguiente.inicio)}` }
      : { tono: 'aviso', titulo: 'Afilando las navajas', detalle: `Abrimos hoy a las ${aTextoBonito(siguiente.inicio)}` };
  }

  return { tono: 'cerrado', titulo: 'Cerrado por hoy', detalle: `Te esperamos ${proximaApertura(hoy, FECHAS_BLOQUEADAS)}` };
};

