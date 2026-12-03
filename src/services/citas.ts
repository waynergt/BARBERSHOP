import { db } from "../firebase/config";
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  serverTimestamp,
  doc,
  runTransaction,
  writeBatch,
  updateDoc,
  deleteField,
  type Timestamp,
} from "firebase/firestore/lite";
import { aMinutos, DURACION_POR_DEFECTO, type Bloque } from "../utils/horarios";
import { MINUTOS_PARA_CONFIRMAR } from "../data/negocio";

// =====================================================================
//  CÓMO SE GUARDAN LOS DATOS
//  - citas/{id}      → datos completos (nombre, teléfono...). SOLO el admin puede leerlas.
//  - agenda/{fecha}  → { bloques: [{ id, inicio, fin }], pendientes: { id: hora } } para cada día.
//                      Es pública y NO tiene datos personales: sirve para mostrar qué horas
//                      están ocupadas. "pendientes" = reservas de la web que Josué aún no confirma:
//                      apartan la hora solo MINUTOS_PARA_CONFIRMAR minutos.
//  Al reservar, la cita y su bloque en la agenda se guardan juntos en una transacción,
//  así dos personas no pueden quedarse con la misma hora.
// =====================================================================

export interface Cita {
  id?: string;
  clienteNombre: string;
  fecha: string;            // AAAA-MM-DD
  hora: string;             // hora de inicio, ej. "02:30 PM"
  telefono?: string;
  estado?: 'confirmada' | 'pendiente' | 'cancelada';
  codigo?: string;          // código corto que va en el WhatsApp (ej. "A7K2")
  creadoEn?: Timestamp;
  actualizadoEn?: Timestamp; // lo pone el panel cada vez que cambia algo de la cita
  motivoCancelacion?: string;
  // --- Campos nuevos (las citas viejas no los tienen) ---
  servicioId?: string;
  servicioNombre?: string;
  duracion?: number;        // minutos
  horaFin?: string;         // ej. "03:20 PM"
  precio?: number | null;
  inicio?: number;          // minutos desde medianoche (igual que "hora")
  // --- Solo los pone el panel ---
  tipo?: 'cita' | 'bloqueo';      // 'bloqueo' = horario apartado por el barbero (no es cliente)
  origen?: 'web' | 'panel';       // de dónde vino la cita
  asistio?: boolean;              // true = vino, false = no vino, sin valor = sin marcar
}

export interface BloqueAgenda extends Bloque { id: string }
type Pendientes = Record<string, Timestamp>;
interface DocAgenda { bloques?: BloqueAgenda[]; pendientes?: Pendientes }

const CITAS = "citas";
const AGENDA = "agenda";

/** Convierte una cita en el bloque de tiempo que ocupa. */
export const bloqueDeCita = (cita: Cita): Bloque => {
  const inicio = cita.inicio ?? aMinutos(cita.hora);
  return { inicio, fin: inicio + (cita.duracion ?? DURACION_POR_DEFECTO) };
};

const choca = (a: Bloque, b: Bloque) => a.inicio < b.fin && a.fin > b.inicio;

const MS_PARA_CONFIRMAR = MINUTOS_PARA_CONFIRMAR * 60_000;

/** Momento (ms) en que una reserva pendiente deja de apartar la hora. */
export const venceEn = (creado?: Timestamp | null) => (creado ? creado.toMillis() + MS_PARA_CONFIRMAR : null);

/** Estado real de una cita: una pendiente que nadie confirmó a tiempo queda "vencida". */
export const estadoDeCita = (c: Cita, ahora = Date.now()): 'confirmada' | 'pendiente' | 'vencida' | 'cancelada' => {
  if (c.estado === 'cancelada') return 'cancelada';
  if (c.estado !== 'pendiente') return 'confirmada'; // las citas viejas no tienen estado
  const vence = venceEn(c.creadoEn);
  return vence != null && vence <= ahora ? 'vencida' : 'pendiente';
};

/** Bloques que de verdad ocupan la hora (sin las reservas pendientes que ya vencieron). */
const bloquesVigentes = (data: DocAgenda | undefined, ahora = Date.now()) => {
  const pendientes = data?.pendientes ?? {};
  return (data?.bloques ?? []).filter(b => {
    const vence = venceEn(pendientes[b.id]);
    return vence == null || vence > ahora;
  });
};

const sinClave = (obj: Pendientes, clave: string) => {
  const copia = { ...obj };
  delete copia[clave];
  return copia;
};

/** Código de 4 caracteres fácil de leer (sin 0/O ni 1/I/L). */
const generarCodigo = () => {
  const letras = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), n => letras[n % letras.length]).join('');
};

// 1. Bloques ocupados de un día (lo usa la página pública).
//    Se recuerda 1 minuto por día: cambiar de día y regresar no vuelve a gastar lecturas
//    (el plan gratis de Firebase permite 50,000 lecturas al día).
const MS_CACHE_AGENDA = 60_000;
const cacheAgenda = new Map<string, { hasta: number; datos: Promise<DocAgenda | undefined> }>();

export const obtenerBloquesOcupados = async (fecha: string, { forzar = false } = {}): Promise<Bloque[]> => {
  const guardado = cacheAgenda.get(fecha);
  if (forzar || !guardado || guardado.hasta < Date.now()) {
    const datos = getDoc(doc(db, AGENDA, fecha)).then(snap => snap.data() as DocAgenda | undefined);
    cacheAgenda.set(fecha, { hasta: Date.now() + MS_CACHE_AGENDA, datos });
    datos.catch(() => cacheAgenda.delete(fecha)); // si falló, el próximo intento vuelve a leer
  }
  return bloquesVigentes(await cacheAgenda.get(fecha)!.datos);
};

// 2. Guardar nueva cita. La transacción vuelve a leer la agenda y, si alguien tomó
//    la hora un segundo antes, falla con HORARIO_OCUPADO en vez de duplicarla.
//    El panel puede pasar `forzar` para encimar una cita a propósito (ej. un cliente rápido).
//    Las reservas de la web quedan 'pendiente' (con código para el WhatsApp); las del panel, confirmadas.
export const crearCita = async (cita: Omit<Cita, 'id' | 'estado' | 'inicio' | 'codigo' | 'creadoEn'>, { forzar = false } = {}) => {
  const citaRef = doc(collection(db, CITAS));
  const agendaRef = doc(db, AGENDA, cita.fecha);
  const inicio = aMinutos(cita.hora);
  const duracion = cita.duracion ?? DURACION_POR_DEFECTO;
  const nuevo: BloqueAgenda = { id: citaRef.id, inicio, fin: inicio + duracion };
  const pendiente = cita.origen !== 'panel';
  const codigo = pendiente ? generarCodigo() : undefined;

  try {
    await runTransaction(db, async (tx) => {
      const agendaSnap = await tx.get(agendaRef);
      const data = agendaSnap.data() as DocAgenda | undefined;
      if (!forzar && bloquesVigentes(data).some(b => choca(b, nuevo))) throw new Error("HORARIO_OCUPADO");

      tx.set(citaRef, {
        ...cita, duracion, inicio, creadoEn: serverTimestamp(),
        ...(pendiente ? { estado: 'pendiente', codigo } : { estado: 'confirmada' }),
      });
      // merge: no toca los demás pendientes; el público solo puede agregar el suyo
      tx.set(agendaRef, {
        bloques: [...(data?.bloques ?? []), nuevo],
        ...(pendiente ? { pendientes: { [citaRef.id]: serverTimestamp() } } : {}),
      }, { merge: true });
    });
    cacheAgenda.delete(cita.fecha);
    return { id: citaRef.id, codigo };
  } catch (e) {
    console.error("Error al crear cita: ", e);
    throw e;
  }
};

// 3. Citas para el panel (solo admin). Por defecto trae desde `desde` en adelante
//    para no descargar toda la historia; sin `desde` trae todo.
export const obtenerCitas = async (desde?: string): Promise<Cita[]> => {
  const col = collection(db, CITAS);
  const q = desde ? query(col, where("fecha", ">=", desde)) : col;
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Cita));
};

// 3b. (Solo admin) Solo las citas NUEVAS o MODIFICADAS desde `desde`: así el panel se pone al día
//     sin volver a descargar todas (en el plan gratis cada documento leído cuenta: 50,000 al día).
export const obtenerCitasCambiadas = async (desde: Timestamp): Promise<Cita[]> => {
  const col = collection(db, CITAS);
  const [nuevas, cambiadas] = await Promise.all([
    getDocs(query(col, where("creadoEn", ">=", desde))),
    getDocs(query(col, where("actualizadoEn", ">=", desde))),
  ]);
  const porId = new Map<string, Cita>();
  [...nuevas.docs, ...cambiadas.docs].forEach(d => porId.set(d.id, { id: d.id, ...d.data() } as Cita));
  return [...porId.values()];
};

// 3c. (Solo admin) Todo el historial de un cliente (para el buscador), sin descargar toda la colección.
export const obtenerCitasDeTelefono = async (telefono: string): Promise<Cita[]> => {
  const snapshot = await getDocs(query(collection(db, CITAS), where("telefono", "==", telefono)));
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Cita));
};

// 4. Cancelar cita con motivo (solo admin): marca la cita y libera su hora en la agenda.
export const cancelarCita = async (cita: Cita, motivo?: string) => {
  if (!cita.id) return;
  const citaRef = doc(db, CITAS, cita.id);
  const agendaRef = doc(db, AGENDA, cita.fecha);
  await runTransaction(db, async (tx) => {
    const agendaSnap = await tx.get(agendaRef);
    tx.update(citaRef, {
      estado: 'cancelada',
      motivoCancelacion: motivo || "Sin motivo especificado",
      actualizadoEn: serverTimestamp(),
    });
    if (agendaSnap.exists()) {
      const data = agendaSnap.data() as DocAgenda;
      tx.set(agendaRef, {
        bloques: (data.bloques ?? []).filter(b => b.id !== cita.id),
        pendientes: sinClave(data.pendientes ?? {}, cita.id!),
      });
    }
  });
};

// 4a. (Solo admin) Confirmar una reserva pendiente: deja de vencer.
//     Si ya había vencido y alguien más tomó esa hora, falla con HORARIO_OCUPADO.
export const confirmarCita = async (cita: Cita) => {
  if (!cita.id) return;
  const id = cita.id;
  const citaRef = doc(db, CITAS, id);
  const agendaRef = doc(db, AGENDA, cita.fecha);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(agendaRef);
    const data = (snap.data() as DocAgenda | undefined) ?? {};
    const propio: BloqueAgenda = { id, ...bloqueDeCita(cita) };
    const vigentes = bloquesVigentes(data);
    if (!vigentes.some(b => b.id === id) && vigentes.some(b => choca(b, propio))) throw new Error("HORARIO_OCUPADO");

    tx.update(citaRef, { estado: 'confirmada', actualizadoEn: serverTimestamp() });
    tx.set(agendaRef, {
      bloques: [...(data.bloques ?? []).filter(b => b.id !== id), propio],
      pendientes: sinClave(data.pendientes ?? {}, id),
    });
  });
};

// 4b. (Solo admin) Marcar si el cliente vino o no (null = quitar la marca)
export const marcarAsistencia = async (cita: Cita, asistio: boolean | null) => {
  if (!cita.id) return;
  await updateDoc(doc(db, CITAS, cita.id), { asistio: asistio ?? deleteField(), actualizadoEn: serverTimestamp() });
};

// 4c. (Solo admin) Citas entre dos fechas (para el resumen del mes)
export const obtenerCitasEntre = async (desde: string, hasta: string): Promise<Cita[]> => {
  const q = query(collection(db, CITAS), where("fecha", ">=", desde), where("fecha", "<=", hasta));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Cita));
};

// 5. (Solo admin) Reconstruye la agenda pública de los días que vienen a partir de las citas.
//    Sirve para pasar las citas que existían antes de este cambio y para corregir cualquier
//    diferencia. El panel lo ejecuta solo cada vez que se abre.
//    También limpia las reservas pendientes que vencieron sin confirmarse.
export const sincronizarAgenda = async (citas: Cita[], desde: string) => {
  const ahora = Date.now();
  const porFecha = new Map<string, { bloques: BloqueAgenda[]; pendientes: Pendientes }>();
  const idsConocidos = new Set(citas.map(c => c.id));
  for (const c of citas) {
    if (c.fecha < desde || !c.id) continue;
    if (!porFecha.has(c.fecha)) porFecha.set(c.fecha, { bloques: [], pendientes: {} });
    const dia = porFecha.get(c.fecha)!;
    const estado = estadoDeCita(c, ahora);
    if (estado === 'confirmada' || estado === 'pendiente') dia.bloques.push({ id: c.id, ...bloqueDeCita(c) });
    if (estado === 'pendiente' && c.creadoEn) dia.pendientes[c.id] = c.creadoEn;
  }
  if (porFecha.size === 0) return 0;

  // Solo escribe los días que de verdad cambiaron
  const actuales = await Promise.all([...porFecha.keys()].map(f => getDoc(doc(db, AGENDA, f))));
  const firma = (bs: BloqueAgenda[], ps: Pendientes) =>
    bs.map(b => `${b.id}:${b.inicio}-${b.fin}`).sort().join('|') + '#' + Object.keys(ps).sort().join('|');
  const batch = writeBatch(db);
  let cambios = 0;
  actuales.forEach(snap => {
    const data = (snap.data() as DocAgenda | undefined) ?? {};
    const actual = data.bloques ?? [];
    const pendActual = data.pendientes ?? {};
    // Si entró una reserva nueva mientras se abría el panel, se conserva (con su vencimiento).
    const nuevos = actual.filter(b => !idsConocidos.has(b.id));
    const esperado = [...porFecha.get(snap.id)!.bloques, ...nuevos];
    const pendEsperado: Pendientes = { ...porFecha.get(snap.id)!.pendientes };
    nuevos.forEach(b => { if (pendActual[b.id]) pendEsperado[b.id] = pendActual[b.id]; });
    if (firma(esperado, pendEsperado) !== firma(actual, pendActual)) {
      batch.set(snap.ref, { bloques: esperado, pendientes: pendEsperado });
      cambios++;
    }
  });
  if (cambios) await batch.commit();
  return cambios;
};
