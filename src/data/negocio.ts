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
