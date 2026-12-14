// =====================================================================
//  CLIENTES DESTACADOS QUE EL BARBERO CAMBIA DESDE EL PANEL
//  config/destacados → { lista: [{ id, nombre, detalle?, instagram?, foto: "data:image/..." }] }
//  Las fotos van comprimidas DENTRO del documento (sin Firebase Storage, que pide plan de pago).
//  Así la página gasta UNA sola lectura para toda la galería, y solo si el cliente baja hasta ella.
//  Si el documento aún no existe, se usan los de src/data/destacados.ts.
// =====================================================================
import { db } from "../firebase/config";
import { doc, getDoc, setDoc } from "firebase/firestore/lite";
import { DESTACADOS, type Destacado } from "../data/destacados";

export const MAX_DESTACADOS = 12;
/** Un documento de Firestore aguanta 1 MB; dejamos margen. */
export const MAX_BYTES = 900_000;

const REF = () => doc(db, "config", "destacados");
const CLAVE_SESION = "jb-destacados-v1";
const MINUTOS_SESION = 30;

const limpiar = (lista: unknown): Destacado[] =>
  (Array.isArray(lista) ? lista : [])
    .filter(d => d && typeof d.nombre === "string" && typeof d.foto === "string" && d.foto.startsWith("data:image/"))
    .map(d => ({
      id: String(d.id), nombre: d.nombre.slice(0, 40), foto: d.foto,
      ...(d.detalle ? { detalle: String(d.detalle).slice(0, 60) } : {}),
      ...(d.instagram ? { instagram: String(d.instagram).slice(0, 40) } : {}),
    }));

let cache: Promise<{ lista: Destacado[]; guardada: boolean }> | null = null;

/**
 * Lista de destacados. `guardada` = false si todavía no se ha guardado nada desde el panel
 * (entonces viene la lista escrita en el código).
 * Para no gastar lecturas, la página la guarda 30 min en el navegador.
 */
export const obtenerDestacados = (forzar = false) => {
  if (!forzar && !cache) {
    try {
      const s = JSON.parse(sessionStorage.getItem(CLAVE_SESION) ?? "null");
      if (s && Date.now() - s.t < MINUTOS_SESION * 60_000) cache = Promise.resolve({ lista: s.lista, guardada: s.guardada });
    } catch { /* sin almacenamiento: se lee de Firebase */ }
  }
  if (!cache || forzar) {
    cache = getDoc(REF())
      .then(snap => {
        const res = snap.exists() ? { lista: limpiar(snap.data().lista), guardada: true } : { lista: DESTACADOS, guardada: false };
        if (res.guardada) {
          try { sessionStorage.setItem(CLAVE_SESION, JSON.stringify({ t: Date.now(), ...res })); } catch { /* lleno: no pasa nada */ }
        }
        return res;
      })
      .catch(() => ({ lista: DESTACADOS, guardada: false }));
  }
  return cache;
};

/** Pasa una foto (archivo o dirección) a data:… para guardarla dentro del documento. */
const aDataUrl = async (src: string) => {
  if (src.startsWith("data:")) return src;
  const img = await cargarImagen(src);
  return comprimir(img, { zoom: 1, x: 0.5, y: 0.5 });
};

/** Solo admin. Guarda la lista completa (en orden). */
export const guardarDestacados = async (lista: Destacado[]) => {
  const conFotos = await Promise.all(lista.map(async d => ({ ...d, foto: await aDataUrl(d.foto) })));
  const datos = limpiar(conFotos);
  if (JSON.stringify(datos).length > MAX_BYTES) throw new Error("MUY_GRANDE");
  await setDoc(REF(), { lista: datos });
  try { sessionStorage.removeItem(CLAVE_SESION); } catch { /* nada */ }
  cache = Promise.resolve({ lista: datos, guardada: true });
  return datos;
};

// ---------- Fotos: recorte 4:5 y compresión en el mismo celular ----------
export const ANCHO = 480, ALTO = 600;

export interface Encuadre { zoom: number; x: number; y: number } // x, y de 0 a 1 (0.5 = centro)

export const cargarImagen = (src: string) => new Promise<HTMLImageElement>((ok, mal) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => mal(new Error("IMAGEN"));
  img.src = src;
});

/** Dibuja la parte elegida de la foto en un lienzo 480×600. */
export const dibujar = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, { zoom, x, y }: Encuadre) => {
  const escala = Math.max(ANCHO / img.naturalWidth, ALTO / img.naturalHeight) * zoom;
  const w = img.naturalWidth * escala, h = img.naturalHeight * escala;
  ctx.fillStyle = "#111";
  ctx.fillRect(0, 0, ANCHO, ALTO);
  ctx.drawImage(img, -(w - ANCHO) * x, -(h - ALTO) * y, w, h);
};

/** WEBP si el navegador sabe hacerlo (Chrome/Android); si no, JPEG (iPhone). ~30–50 KB. */
export const comprimir = (img: HTMLImageElement, encuadre: Encuadre) => {
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO; lienzo.height = ALTO;
  dibujar(lienzo.getContext("2d")!, img, encuadre);
  const webp = lienzo.toDataURL("image/webp", 0.75);
  return webp.startsWith("data:image/webp") ? webp : lienzo.toDataURL("image/jpeg", 0.78);
};
