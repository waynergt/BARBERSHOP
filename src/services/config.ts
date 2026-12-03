// =====================================================================
//  CONFIGURACIÓN QUE EL BARBERO CAMBIA DESDE EL PANEL
//  config/negocio → { fechas: ["2026-12-24", ...], motivos: { "2026-12-24": "Navidad" } }
//  Lectura pública (la página de reservas la necesita); solo el admin la cambia.
// =====================================================================
import { db } from "../firebase/config";
import { doc, getDoc, setDoc } from "firebase/firestore/lite";
import { FECHAS_BLOQUEADAS } from "../data/negocio";

export interface DiasLibres {
  fechas: string[];                  // AAAA-MM-DD, ordenadas
  motivos: Record<string, string>;   // fecha → motivo (opcional)
}

const REF = () => doc(db, "config", "negocio");

let cache: Promise<DiasLibres> | null = null;

/** Días libres guardados en Firebase + los que estén escritos en el código. */
export const obtenerDiasLibres = (forzar = false): Promise<DiasLibres> => {
  if (!cache || forzar) {
    cache = getDoc(REF())
      .then(snap => {
        const data = snap.data() ?? {};
        const fechas = new Set<string>([...FECHAS_BLOQUEADAS, ...((data.fechas as string[]) ?? [])]);
        return { fechas: [...fechas].sort(), motivos: (data.motivos as Record<string, string>) ?? {} };
      })
      .catch(() => ({ fechas: [...FECHAS_BLOQUEADAS], motivos: {} }));
  }
  return cache;
};

/** Solo admin. Guarda la lista completa de días libres. */
export const guardarDiasLibres = async (dias: DiasLibres) => {
  const fechas = [...new Set(dias.fechas)].sort();
  const motivos = Object.fromEntries(Object.entries(dias.motivos).filter(([f, m]) => fechas.includes(f) && m.trim()));
  await setDoc(REF(), { fechas, motivos }, { merge: true });
  cache = Promise.resolve({ fechas: [...new Set([...FECHAS_BLOQUEADAS, ...fechas])].sort(), motivos });
};
