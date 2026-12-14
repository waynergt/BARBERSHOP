// =====================================================================
//  CONFIGURACIÓN QUE EL BARBERO CAMBIA DESDE EL PANEL
//  config/negocio → { fechas: ["2026-12-24", ...], motivos: { "2026-12-24": "Navidad" },
//                     especiales: [{ id, nombre, desde, hasta, abre, cierra, almuerzo }] }
//  Lectura pública (la página de reservas la necesita); solo el admin la cambia.
// =====================================================================
import { db } from "../firebase/config";
import { doc, getDoc, setDoc } from "firebase/firestore/lite";
import { FECHAS_BLOQUEADAS } from "../data/negocio";
import { establecerHorariosEspeciales, type HorarioEspecial } from "../utils/horarios";

export interface DiasLibres {
  fechas: string[];                  // AAAA-MM-DD, ordenadas
  motivos: Record<string, string>;   // fecha → motivo (opcional)
  especiales: HorarioEspecial[];     // horarios especiales (Navidad, etc.)
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
/** Descarta lo que venga mal escrito para que nunca rompa la página. */
const limpiarEspeciales = (lista: unknown): HorarioEspecial[] =>
  (Array.isArray(lista) ? lista : [])
    .filter((e): e is HorarioEspecial => !!e && typeof e === 'object'
      && FECHA.test(e.desde) && FECHA.test(e.hasta) && e.desde <= e.hasta
      && Number.isInteger(e.abre) && Number.isInteger(e.cierra) && e.abre >= 0 && e.cierra <= 1440 && e.abre < e.cierra)
    .map(e => ({ id: String(e.id), nombre: String(e.nombre ?? '').slice(0, 40), desde: e.desde, hasta: e.hasta, abre: e.abre, cierra: e.cierra, almuerzo: !!e.almuerzo }))
    .sort((a, b) => a.desde.localeCompare(b.desde));

const REF = () => doc(db, "config", "negocio");

let cache: Promise<DiasLibres> | null = null;

/** Días libres guardados en Firebase + los que estén escritos en el código. */
export const obtenerDiasLibres = (forzar = false): Promise<DiasLibres> => {
  if (!cache || forzar) {
    cache = getDoc(REF())
      .then(snap => {
        const data = snap.data() ?? {};
        const fechas = new Set<string>([...FECHAS_BLOQUEADAS, ...((data.fechas as string[]) ?? [])]);
        const especiales = limpiarEspeciales(data.especiales);
        establecerHorariosEspeciales(especiales);
        return { fechas: [...fechas].sort(), motivos: (data.motivos as Record<string, string>) ?? {}, especiales };
      })
      .catch(() => ({ fechas: [...FECHAS_BLOQUEADAS], motivos: {}, especiales: [] }));
  }
  return cache;
};

/** Solo admin. Guarda la lista completa de días libres. */
export const guardarDiasLibres = async (dias: Omit<DiasLibres, 'especiales'>) => {
  const fechas = [...new Set(dias.fechas)].sort();
  const motivos = Object.fromEntries(Object.entries(dias.motivos).filter(([f, m]) => fechas.includes(f) && m.trim()));
  await setDoc(REF(), { fechas, motivos }, { merge: true });
  const antes = cache ? await cache : null;
  cache = Promise.resolve({ fechas: [...new Set([...FECHAS_BLOQUEADAS, ...fechas])].sort(), motivos, especiales: antes?.especiales ?? [] });
};

/** Solo admin. Guarda la lista completa de horarios especiales. */
export const guardarHorariosEspeciales = async (lista: HorarioEspecial[]) => {
  const especiales = limpiarEspeciales(lista);
  await setDoc(REF(), { especiales }, { merge: true });
  establecerHorariosEspeciales(especiales);
  const antes = cache ? await cache : null;
  cache = Promise.resolve({ fechas: antes?.fechas ?? [...FECHAS_BLOQUEADAS], motivos: antes?.motivos ?? {}, especiales });
};
