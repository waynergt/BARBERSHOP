// Llena el EMULADOR local con un admin y citas de prueba (nunca toca los datos reales).
// Uso (con los emuladores corriendo):  node scripts/datos-demo.mjs
// Luego: npm run dev:emulador  → http://localhost:5174/admin
//
// Cuenta de prueba del panel (solo existe en el emulador):
//   usuario: demo   contraseña: demo-barberia-2026
const PROYECTO = "demo-jbarber";
const USUARIO = "demo@jbarber.app";
const CLAVE = "demo-barberia-2026";
const FS = `http://127.0.0.1:8080/v1/projects/${PROYECTO}/databases/(default)/documents`;
const AUTH = "http://127.0.0.1:9099";
const owner = { Authorization: "Bearer owner", "Content-Type": "application/json" };

const fecha = (dias) => {
  const d = new Date(); d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const texto = (min) => {
  const h = Math.floor(min / 60) % 24, m = min % 60;
  return `${String(h % 12 === 0 ? 12 : h % 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const valor = (v) => v === null ? { nullValue: null }
  : v instanceof Date ? { timestampValue: v.toISOString() }
  : typeof v === "boolean" ? { booleanValue: v }
  : typeof v === "number" ? { integerValue: String(v) }
    : { stringValue: String(v) };

// 1. Borrar lo que hubiera en el emulador
await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROYECTO}/databases/(default)/documents`, { method: "DELETE" });
await fetch(`${AUTH}/emulator/v1/projects/${PROYECTO}/accounts`, { method: "DELETE" });

// 2. Crear el usuario del panel y marcarlo como admin
const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: USUARIO, password: CLAVE, returnSecureToken: true }),
});
const { localId } = await r.json();
await fetch(`${FS}/admins/${localId}`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields: { nombre: valor("Demo") } }) });

// 3. Citas de ejemplo alrededor de la hora actual
const ahora = new Date();
const minAhora = ahora.getHours() * 60 + ahora.getMinutes();
const r30 = (m) => Math.floor(m / 30) * 30;
const servicios = [
  ["Fade", 50, 50], ["Taper Fade", 40, 40], ["Fade + barba", 60, 60], ["Mullet", 30, 35],
  ["Corte formal", 20, null], ["Mohicano", 50, 50], ["Pigmentación de cejas", 30, 50],
];
const nombres = ["Carlos Méndez", "Luis Pérez", "Diego Ramírez", "Andrés López", "Kevin García", "José Morales", "Brandon Cruz", "Mario Castillo"];
const citas = [
  // hoy: una que ya pasó, una en la silla, dos que vienen y una cancelada
  { dia: 0, inicio: Math.max(r30(minAhora) - 90, 0), s: 0, n: 0 },
  { dia: 0, inicio: r30(minAhora) - 10, s: 2, n: 1 },
  { dia: 0, inicio: r30(minAhora) + 60, s: 1, n: 2 },
  { dia: 0, inicio: r30(minAhora) + 120, s: 4, n: 3 },
  { dia: 0, inicio: r30(minAhora) + 150, s: 3, n: 4, cancelada: true },
  { dia: 1, inicio: 9 * 60, s: 5, n: 5 },
  { dia: 1, inicio: 15 * 60, s: 0, n: 6 },
  { dia: 1, inicio: 20 * 60 + 30, s: 6, n: 7 },
  { dia: 3, inicio: 10 * 60, s: 2, n: 0 },
  { dia: 1, inicio: 17 * 60, s: 0, n: 0, bloqueo: "Cita médica", dur: 90 },
  { dia: -1, inicio: 10 * 60, s: 0, n: 1, asistio: true },
  { dia: -1, inicio: 15 * 60, s: 1, n: 3, asistio: false },
  { dia: -1, inicio: 18 * 60, s: 2, n: 5 },
  { dia: -2, inicio: 11 * 60, s: 0, n: 0, asistio: true },
  { dia: -2, inicio: 16 * 60, s: 3, n: 2, cancelada: true },
  { dia: -3, inicio: 9 * 60, s: 0, n: 6, asistio: true },
  { dia: -3, inicio: 14 * 60, s: 2, n: 0, asistio: true },
  { dia: -4, inicio: 10 * 60, s: 1, n: 7, asistio: true },
  { dia: -5, inicio: 16 * 60, s: 0, n: 1, asistio: true },
  { dia: -6, inicio: 11 * 60, s: 5, n: 2, asistio: true },
  { dia: -8, inicio: 15 * 60, s: 0, n: 3, asistio: false },
  // reservas de la web por confirmar: una recién hecha y otras que vencieron sin WhatsApp
  { dia: 2, inicio: 11 * 60, s: 1, n: 2, pendiente: 6, codigo: "K7QM" },
  { dia: 1, inicio: 12 * 60, s: 0, n: 3, pendiente: 150, codigo: "P4RT" },
  { dia: -2, inicio: 9 * 60, s: 0, n: 3, pendiente: 60 * 24 * 2, codigo: "ZX9W" },
].filter(c => c.inicio >= 0 && c.inicio < 24 * 60);

for (const [i, c] of citas.entries()) {
  const [servicio, duracionServ, precio] = servicios[c.s];
  const duracion = c.dur ?? duracionServ;
  const campos = c.bloqueo ? {
    clienteNombre: c.bloqueo, fecha: fecha(c.dia), hora: texto(c.inicio), horaFin: texto(c.inicio + duracion),
    inicio: c.inicio, duracion, precio: null, estado: "confirmada", tipo: "bloqueo", origen: "panel",
  } : {
    clienteNombre: nombres[c.n], telefono: String(55550000 + c.n * 1111), fecha: fecha(c.dia),
    hora: texto(c.inicio), horaFin: texto(c.inicio + duracion), inicio: c.inicio, duracion,
    servicioId: servicio.toLowerCase().replace(/\W+/g, "-"), servicioNombre: servicio, precio,
    estado: c.cancelada ? "cancelada" : c.pendiente ? "pendiente" : "confirmada",
    ...(c.pendiente ? { codigo: c.codigo, creadoEn: new Date(Date.now() - c.pendiente * 60_000) } : {}),
    ...(c.cancelada ? { motivoCancelacion: "El cliente pidió cambiar de día" } : {}),
  };
  if (c.asistio !== undefined) campos.asistio = c.asistio;
  const fields = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, valor(v)]));
  await fetch(`${FS}/citas/demo-${i}`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields }) });
}

// 4. Un número bloqueado
await fetch(`${FS}/bloqueados/55558888`, { method: "PATCH", headers: owner, body: JSON.stringify({ fields: {
  nombre: valor("Pedro Bromas"), motivo: valor("Reservas de broma"), creadoEn: valor(new Date()),
} }) });

console.log(`Listo: ${citas.length} citas de prueba. Panel: usuario "demo" / contraseña "${CLAVE}"`);
