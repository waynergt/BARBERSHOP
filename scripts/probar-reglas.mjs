// Prueba las reglas de Firestore en el EMULADOR local (nunca toca la base de datos real).
// Uso:  npm run test:reglas
import assert from "node:assert/strict";
import { initializeApp } from "firebase/app";
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  collection, runTransaction, serverTimestamp, setLogLevel, Timestamp,
} from "firebase/firestore/lite";
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signOut } from "firebase/auth";

const PROYECTO = "demo-jbarber";
const app = initializeApp({ projectId: PROYECTO, apiKey: "demo-key" });
const db = getFirestore(app);
setLogLevel("silent"); // los "permission-denied" esperados no ensucian la salida
connectFirestoreEmulator(db, "127.0.0.1", 8080);
const auth = getAuth(app);
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });

let ok = 0, fallos = 0;
const prueba = async (nombre, fn) => {
  try { await fn(); ok++; console.log("  ✓", nombre); }
  catch (e) { fallos++; console.log("  ✗", nombre, "\n     ", e.message); }
};
const debeFallar = async (p) => {
  try { await p; } catch (e) { if (/permission|PERMISSION_DENIED|insufficient/i.test(e.code + e.message)) return; throw e; }
  throw new Error("Se permitió algo que debía bloquearse");
};

// Igual que crearCita() de src/services/citas.ts: la web reserva "pendiente" (vence en 2 horas),
// el panel (origen: "panel") reserva ya confirmada.
const MS_CONFIRMAR = 120 * 60_000;
const vigentes = (d) => (d?.bloques ?? []).filter(b => {
  const t = d?.pendientes?.[b.id];
  return !t || t.toMillis() + MS_CONFIRMAR > Date.now();
});
const reservar = async (fecha, inicio, duracion, extra = {}, {
  pendientes = (id) => ({ [id]: serverTimestamp() }), // lo que escribe la web en agenda.pendientes
  merge = true,
  quitar = [], // campos que se omiten de la cita
} = {}) => {
  const panel = extra.origen === "panel";
  const citaRef = doc(collection(db, "citas"));
  const agendaRef = doc(db, "agenda", fecha);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(agendaRef);
    const bloques = snap.data()?.bloques ?? [];
    const nuevo = { id: citaRef.id, inicio, fin: inicio + duracion };
    if (vigentes(snap.data()).some(b => nuevo.inicio < b.fin && nuevo.fin > b.inicio)) throw new Error("HORARIO_OCUPADO");
    const cita = {
      clienteNombre: "Cliente", telefono: "55555555", fecha, hora: "09:00 AM", horaFin: "10:00 AM",
      servicioId: "fade", servicioNombre: "Fade", precio: 50, inicio, duracion,
      ...(panel ? { estado: "confirmada" } : { estado: "pendiente", codigo: "AB12" }),
      creadoEn: serverTimestamp(), ...extra,
    };
    quitar.forEach(k => delete cita[k]);
    tx.set(citaRef, cita);
    const pend = panel ? null : pendientes(citaRef.id);
    tx.set(agendaRef, { bloques: [...bloques, nuevo], ...(pend ? { pendientes: pend } : {}) }, { merge });
  });
  return citaRef.id;
};
const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const RAIZ = `http://127.0.0.1:8080/v1/projects/${PROYECTO}/databases/(default)/documents`;

const F = "2030-01-15";

console.log("\nPúblico (sin sesión):");
let idPublico;
await prueba("puede reservar una cita válida", async () => { idPublico = await reservar(F, 540, 60); });
await prueba("puede leer la agenda pública", async () => {
  const s = await getDoc(doc(db, "agenda", F));
  assert.equal(s.data().bloques.length, 1);
});
await prueba("NO puede reservar una hora que choca", async () => {
  await assert.rejects(reservar(F, 570, 30), /HORARIO_OCUPADO/);
});
let idPendiente;
await prueba("puede reservar justo después", async () => { idPendiente = await reservar(F, 600, 30); });
await prueba("la reserva queda pendiente con la hora del servidor", async () => {
  const s = await getDoc(doc(db, "agenda", F));
  assert.ok(s.data().pendientes[idPendiente] instanceof Timestamp);
});
await prueba("NO puede reservar ya confirmada", () => debeFallar(reservar("2030-01-17", 540, 30, { estado: "confirmada" })));
await prueba("NO puede reservar sin código", () => debeFallar(reservar("2030-01-17", 540, 30, {}, { quitar: ["codigo"] })));
await prueba("NO puede reservar con un código raro", () => debeFallar(reservar("2030-01-17", 540, 30, { codigo: "<b>" })));
await prueba("NO puede apartar la hora sin que venza (sin pendiente)", () => debeFallar(
  reservar("2030-01-17", 540, 30, {}, { pendientes: () => null })));
await prueba("NO puede inventar una hora de vencimiento lejana", () => debeFallar(
  reservar("2030-01-17", 540, 30, {}, { pendientes: (id) => ({ [id]: Timestamp.fromMillis(Date.now() + 864e5) }) })));
await prueba("NO puede borrar los pendientes de otros", () => debeFallar(
  reservar(F, 720, 30, {}, { merge: false })));
await prueba("puede reservar encima de una reserva que venció", async () => {
  const r = await fetch(`${RAIZ}/agenda/2030-03-01`, {
    method: "PATCH", headers: owner, body: JSON.stringify({ fields: {
      bloques: { arrayValue: { values: [{ mapValue: { fields: { id: { stringValue: "viejo" }, inicio: { integerValue: "600" }, fin: { integerValue: "660" } } } }] } },
      pendientes: { mapValue: { fields: { viejo: { timestampValue: "2020-01-01T00:00:00Z" } } } },
    } }),
  });
  assert.ok(r.ok);
  await reservar("2030-03-01", 600, 30);
});
await prueba("NO puede confirmar su propia reserva", () => debeFallar(updateDoc(doc(db, "citas", idPendiente), { estado: "confirmada" })));
await prueba("NO puede leer las citas (nombres/teléfonos)", () => debeFallar(getDocs(collection(db, "citas"))));
await prueba("NO puede leer una cita por id", () => debeFallar(getDoc(doc(db, "citas", idPublico))));
await prueba("NO puede cancelar una cita", () => debeFallar(updateDoc(doc(db, "citas", idPublico), { estado: "cancelada" })));
await prueba("NO puede borrar una cita", () => debeFallar(deleteDoc(doc(db, "citas", idPublico))));
await prueba("NO puede vaciar la agenda", () => debeFallar(setDoc(doc(db, "agenda", F), { bloques: [] })));
await prueba("NO puede meter un bloque falso sin cita", () => debeFallar(
  setDoc(doc(db, "agenda", F), { bloques: [{ id: idPublico, inicio: 540, fin: 600 }, { id: "x", inicio: 700, fin: 760 }] })));
await prueba("NO puede crear una cita sin registrarla en la agenda", () => debeFallar(
  setDoc(doc(collection(db, "citas")), {
    clienteNombre: "X", telefono: "55555555", fecha: F, hora: "09:00 AM", inicio: 900, duracion: 30,
    estado: "pendiente", codigo: "AB12", creadoEn: serverTimestamp(),
  })));
await prueba("NO puede reservar con teléfono inválido", () => debeFallar(reservar("2030-01-16", 540, 30, { telefono: "123" })));
await prueba("NO puede reservar con campos extra", () => debeFallar(reservar("2030-01-16", 540, 30, { esAdmin: true })));
await prueba("NO puede crear una cita ya cancelada", () => debeFallar(reservar("2030-01-16", 540, 30, { estado: "cancelada" })));
await prueba("NO puede escribirse como admin", async () => {
  await createUserWithEmailAndPassword(auth, "intruso@test.com", "secreta123");
  await debeFallar(setDoc(doc(db, "admins", auth.currentUser.uid), { ok: true }));
});
await prueba("usuario con cuenta pero SIN ser admin NO lee citas", () => debeFallar(getDocs(collection(db, "citas"))));
await signOut(auth);

console.log("\nAdmin:");
const { user } = await createUserWithEmailAndPassword(auth, "barbero@test.com", "secreta123");
// Dar de alta al admin saltándose las reglas (como se hace en la consola de Firebase)
const r = await fetch(`${RAIZ}/admins/${user.uid}`, {
  method: "PATCH", headers: owner,
  body: JSON.stringify({ fields: { nombre: { stringValue: "Barbero" } } }),
});
assert.ok(r.ok, "no se pudo crear el admin de prueba");

await prueba("puede leer las citas", async () => {
  const s = await getDocs(collection(db, "citas"));
  assert.ok(s.size >= 2);
});
await prueba("puede cancelar y liberar la hora", async () => {
  const citaRef = doc(db, "citas", idPublico);
  const agendaRef = doc(db, "agenda", F);
  await runTransaction(db, async (tx) => {
    const a = await tx.get(agendaRef);
    tx.update(citaRef, { estado: "cancelada", motivoCancelacion: "prueba" });
    const { [idPublico]: _, ...pendientes } = a.data().pendientes ?? {};
    tx.set(agendaRef, { bloques: a.data().bloques.filter(b => b.id !== idPublico), pendientes });
  });
  const s = await getDoc(agendaRef);
  assert.equal(s.data().bloques.length, 1);
});
await prueba("puede bloquear un día (config/negocio)", async () => {
  await setDoc(doc(db, "config", "negocio"), { fechas: ["2030-02-01"], motivos: { "2030-02-01": "Vacaciones" } });
});
await prueba("puede poner un horario especial (config/negocio)", async () => {
  await setDoc(doc(db, "config", "negocio"), {
    especiales: [{ id: "nav", nombre: "Navidad", desde: "2030-12-20", hasta: "2030-12-31", abre: 360, cierra: 1440, almuerzo: true }],
  }, { merge: true });
});
const FOTO = "data:image/jpeg;base64," + "A".repeat(40_000);
await prueba("puede guardar la galería de destacados", async () => {
  await setDoc(doc(db, "config", "destacados"), { lista: [{ id: "a", nombre: "Cliente", foto: FOTO }] });
});
await prueba("NO puede guardar más de 12 destacados", () => debeFallar(
  setDoc(doc(db, "config", "destacados"), { lista: Array.from({ length: 13 }, (_, i) => ({ id: String(i), nombre: "X", foto: "data:image/jpeg;base64,AA" })) })));
await prueba("NO puede meter otros campos en la galería", () => debeFallar(
  setDoc(doc(db, "config", "destacados"), { lista: [], otro: true })));
await prueba("puede agregar una cita a mano y un bloqueo", async () => {
  await reservar("2030-02-02", 600, 30, { origen: "panel", tipo: "cita" });
  await reservar("2030-02-02", 900, 120, { origen: "panel", tipo: "bloqueo", clienteNombre: "Cita médica" });
});
await prueba("puede marcar si el cliente vino", async () => {
  await updateDoc(doc(db, "citas", idPublico), { asistio: false });
});
await prueba("puede confirmar una reserva pendiente", async () => {
  const agendaRef = doc(db, "agenda", F);
  await runTransaction(db, async (tx) => {
    const a = (await tx.get(agendaRef)).data();
    const { [idPendiente]: _, ...resto } = a.pendientes;
    tx.update(doc(db, "citas", idPendiente), { estado: "confirmada" });
    tx.set(agendaRef, { bloques: a.bloques, pendientes: resto });
  });
  const s = await getDoc(agendaRef);
  assert.equal(s.data().pendientes[idPendiente], undefined);
});
await prueba("puede bloquear un número", async () => {
  await setDoc(doc(db, "bloqueados", "55551234"), { motivo: "reservas falsas", creadoEn: serverTimestamp() });
  await setDoc(doc(db, "bloqueados", "55559999"), { creadoEn: serverTimestamp() });
});
await prueba("puede ver y desbloquear números", async () => {
  assert.equal((await getDocs(collection(db, "bloqueados"))).size, 2);
  await deleteDoc(doc(db, "bloqueados", "55559999"));
});
await signOut(auth);

console.log("\nPúblico otra vez:");
await prueba("puede leer los días libres", async () => {
  const s = await getDoc(doc(db, "config", "negocio"));
  assert.deepEqual(s.data().fechas, ["2030-02-01"]);
});
await prueba("NO puede cambiar los días libres", () => debeFallar(setDoc(doc(db, "config", "negocio"), { fechas: [] })));
await prueba("puede leer el horario especial", async () => {
  const s = await getDoc(doc(db, "config", "negocio"));
  assert.equal(s.data().especiales[0].abre, 360);
});
await prueba("NO puede cambiar el horario especial", () => debeFallar(
  setDoc(doc(db, "config", "negocio"), { especiales: [] }, { merge: true })));
await prueba("puede leer la galería de destacados", async () => {
  const s = await getDoc(doc(db, "config", "destacados"));
  assert.equal(s.data().lista[0].nombre, "Cliente");
});
await prueba("NO puede cambiar la galería de destacados", () => debeFallar(
  setDoc(doc(db, "config", "destacados"), { lista: [] })));
await prueba("NO puede reservar en un día libre", () => debeFallar(reservar("2030-02-01", 600, 30)));
await prueba("NO puede reservar encima de un horario bloqueado", async () => {
  await assert.rejects(reservar("2030-02-02", 960, 30), /HORARIO_OCUPADO/);
});
await prueba("NO puede mandar campos del panel (origen/tipo/asistio)", () => debeFallar(reservar("2030-02-03", 600, 30, { asistio: true })));
await prueba("la hora liberada se puede volver a reservar", async () => { await reservar(F, 540, 60); });
await prueba("un número bloqueado NO puede reservar", () => debeFallar(reservar("2030-02-04", 600, 30, { telefono: "55551234" })));
await prueba("otro número sí puede reservar ese día", async () => { await reservar("2030-02-04", 600, 30, { telefono: "55550000" }); });
await prueba("NO puede ver la lista de bloqueados", () => debeFallar(getDocs(collection(db, "bloqueados"))));
await prueba("NO puede desbloquearse solo", () => debeFallar(deleteDoc(doc(db, "bloqueados", "55551234"))));

console.log(`\n${ok} pasaron, ${fallos} fallaron\n`);
process.exit(fallos ? 1 : 0);
