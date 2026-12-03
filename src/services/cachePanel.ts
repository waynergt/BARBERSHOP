// =====================================================================
//  COPIA LOCAL DE LAS CITAS DEL PANEL (en el celular/compu del barbero)
//  Al abrir el panel se muestran al instante y solo se pide a Firebase lo que cambió.
//  Así abrir el panel cuesta unas pocas lecturas en vez de una por cada cita.
//  Se borra al cerrar sesión.
// =====================================================================
import { Timestamp } from "firebase/firestore/lite";
import type { Cita } from "./citas";

const CLAVE = "jb-panel-citas-v1";
const CLAVE_AGENDA = "jb-panel-agenda-revisada";
const CAMPOS_FECHA = ["creadoEn", "actualizadoEn"] as const;

interface Guardado { desde: string; marca: number; completa: number; citas: Record<string, unknown>[] }

export interface CachePanel { desde: string; marca: Timestamp; completa: number; citas: Cita[] }

export const leerCachePanel = (): CachePanel | null => {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Guardado | null;
    if (!g?.citas || typeof g.marca !== "number") return null;
    const citas = g.citas.map(c => {
      const x = { ...c };
      CAMPOS_FECHA.forEach(f => { if (typeof x[f] === "number") x[f] = Timestamp.fromMillis(x[f] as number); });
      return x as unknown as Cita;
    });
    return { desde: g.desde, marca: Timestamp.fromMillis(g.marca), completa: g.completa ?? 0, citas };
  } catch {
    return null;
  }
};

/** `completa`: cuándo se descargó todo por última vez (de vez en cuando se vuelve a bajar todo, por seguridad). */
export const guardarCachePanel = (desde: string, marca: Timestamp, completa: number, citas: Cita[]) => {
  try {
    const guardado: Guardado = {
      desde,
      marca: marca.toMillis(),
      completa,
      citas: citas.filter(c => c.fecha >= desde).map(c => {
        const x: Record<string, unknown> = { ...c };
        CAMPOS_FECHA.forEach(f => { if (x[f] instanceof Timestamp) x[f] = (x[f] as Timestamp).toMillis(); });
        return x;
      }),
    };
    localStorage.setItem(CLAVE, JSON.stringify(guardado));
  } catch { /* sin espacio o modo privado: el panel funciona igual, solo lee más */ }
};

export const borrarCachePanel = () => {
  try { localStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE_AGENDA); } catch { /* nada */ }
};

/** La agenda pública se revisa una vez al día por dispositivo (lee un documento por cada día con citas). */
export const agendaRevisadaHoy = (hoy: string) => {
  try { return localStorage.getItem(CLAVE_AGENDA) === hoy; } catch { return false; }
};
export const marcarAgendaRevisada = (hoy: string) => {
  try { localStorage.setItem(CLAVE_AGENDA, hoy); } catch { /* nada */ }
};
