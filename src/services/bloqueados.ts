import { db } from "../firebase/config";
import { collection, getDocs, setDoc, deleteDoc, doc, serverTimestamp, type Timestamp } from "firebase/firestore/lite";

// =====================================================================
//  NÚMEROS BLOQUEADOS (solo admin): bloqueados/{telefono}
//  Las reglas de Firestore no dejan reservar desde un número de esta lista.
// =====================================================================

export interface NumeroBloqueado {
  telefono: string;
  nombre?: string;      // cómo se llamaba en la reserva (para reconocerlo)
  motivo?: string;
  creadoEn?: Timestamp;
}

const BLOQUEADOS = "bloqueados";

export const obtenerBloqueados = async (): Promise<NumeroBloqueado[]> => {
  const snap = await getDocs(collection(db, BLOQUEADOS));
  return snap.docs
    .map(d => ({ telefono: d.id, ...d.data() } as NumeroBloqueado))
    .sort((a, b) => (b.creadoEn?.toMillis() ?? 0) - (a.creadoEn?.toMillis() ?? 0));
};

export const bloquearNumero = async (telefono: string, { nombre, motivo }: { nombre?: string; motivo?: string } = {}) => {
  await setDoc(doc(db, BLOQUEADOS, telefono), {
    ...(nombre ? { nombre } : {}),
    ...(motivo ? { motivo } : {}),
    creadoEn: serverTimestamp(),
  });
};

export const desbloquearNumero = (telefono: string) => deleteDoc(doc(db, BLOQUEADOS, telefono));
