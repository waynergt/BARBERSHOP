// =====================================================================
//  DATOS DEL NEGOCIO que usan la página de reservas y el panel.
// =====================================================================

// Nombre con el que la web habla del barbero ("Josué está almorzando", "Buenas tardes, Josué")
export const NOMBRE_BARBERO = "Josué";

// 👇 FECHAS BLOQUEADAS: fechas que el barbero no trabajará (Formato: AAAA-MM-DD)
// Puedes agregar más separándolas por comas, ej: ["2026-05-15", "2026-12-25"]
export const FECHAS_BLOQUEADAS = ["2026-05-15"];

// 👇 RESERVAS POR CONFIRMAR: una reserva de la web aparta la hora solo por estos minutos.
// Si Josué no la confirma en el panel (cuando le llega el WhatsApp), la hora se libera sola.
// Aun vencida, se puede "Confirmar igual" desde el panel si la hora sigue libre.
export const MINUTOS_PARA_CONFIRMAR = 30;

// 👇 TEMPORADA NAVIDEÑA: la página se pone navideña sola entre estas fechas (mes-día) y se quita sola después.
//    Para apagarla antes, pon NAVIDAD_ACTIVA = false.
export const NAVIDAD_ACTIVA = true;
export const NAVIDAD_DESDE = "12-01";
export const NAVIDAD_HASTA = "01-06"; // Día de Reyes

/** ¿Hoy es temporada navideña? (cruza de un año al siguiente) */
export const esNavidad = (hoy = new Date()) => {
  if (!NAVIDAD_ACTIVA) return false;
  const md = `${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  return md >= NAVIDAD_DESDE || md <= NAVIDAD_HASTA;
};
