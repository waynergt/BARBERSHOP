// Ajustes → Clientes destacados: el barbero agrega, cambia, ordena o quita las fotos de la galería.
// La foto se recorta (4:5) y se comprime en el mismo celular antes de guardarla.
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Destacado } from '../../data/destacados';
import {
  obtenerDestacados, guardarDestacados, cargarImagen, dibujar, comprimir,
  MAX_DESTACADOS, ANCHO, ALTO, type Encuadre,
} from '../../services/destacados';

const campo = 'mt-1 w-full vidrio-suave text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-red-600 placeholder:text-zinc-600';
const boton = 'text-xs font-bold text-zinc-300 px-2.5 py-2 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 transition-colors disabled:opacity-40';

/** "@usuario", "instagram.com/usuario/" o "usuario" → "usuario" */
const limpiarInstagram = (v: string) =>
  v.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');

interface Borrador { id: string | null; nombre: string; detalle: string; instagram: string; foto: string | null; img: HTMLImageElement | null; encuadre: Encuadre }
const vacio: Borrador = { id: null, nombre: '', detalle: '', instagram: '', foto: null, img: null, encuadre: { zoom: 1, x: 0.5, y: 0.5 } };

export default function DestacadosAdmin() {
  const [lista, setLista] = useState<Destacado[] | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [guardando, setGuardando] = useState(false);
  const lienzo = useRef<HTMLCanvasElement>(null);

  useEffect(() => { obtenerDestacados(true).then(r => setLista(r.lista)); }, []);

  // Vista previa del recorte
  useEffect(() => {
    const ctx = lienzo.current?.getContext('2d');
    if (ctx && borrador?.img) dibujar(ctx, borrador.img, borrador.encuadre);
  }, [borrador?.img, borrador?.encuadre]);

  const guardar = async (nueva: Destacado[], mensaje: string) => {
    setGuardando(true);
    try {
      setLista(await guardarDestacados(nueva));
      toast.success(mensaje);
      return true;
    } catch (e) {
      toast.error(e instanceof Error && e.message === 'MUY_GRANDE'
        ? 'Ya no caben más fotos' : 'No se pudo guardar',
        { description: e instanceof Error && e.message === 'MUY_GRANDE' ? 'Quita algún cliente para agregar otro.' : undefined });
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const elegirFoto = async (archivo: File | undefined) => {
    if (!archivo || !borrador) return;
    const url = URL.createObjectURL(archivo);
    try {
      const img = await cargarImagen(url);
      setBorrador(b => b && { ...b, img, foto: null, encuadre: { zoom: 1, x: 0.5, y: 0.5 } });
    } catch {
      toast.error('No se pudo abrir esa foto', { description: 'Prueba con otra (JPG o PNG).' });
    }
  };

  const editar = async (d: Destacado) => {
    setBorrador({ id: d.id, nombre: d.nombre, detalle: d.detalle ?? '', instagram: d.instagram ?? '', foto: d.foto, img: null, encuadre: { zoom: 1, x: 0.5, y: 0.5 } });
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!borrador || !lista) return;
    if (!borrador.img && !borrador.foto) { toast.error('Elige una foto'); return; }
    const foto = borrador.img ? comprimir(borrador.img, borrador.encuadre) : borrador.foto!;
    const nuevo: Destacado = {
      id: borrador.id ?? Date.now().toString(36),
      nombre: borrador.nombre.trim(),
      foto,
      ...(borrador.detalle.trim() ? { detalle: borrador.detalle.trim() } : {}),
      ...(limpiarInstagram(borrador.instagram) ? { instagram: limpiarInstagram(borrador.instagram) } : {}),
    };
    const nueva = borrador.id ? lista.map(d => d.id === borrador.id ? nuevo : d) : [...lista, nuevo];
    if (await guardar(nueva, borrador.id ? 'Cliente actualizado' : 'Cliente agregado a la galería')) setBorrador(null);
  };

  const mover = (i: number, paso: number) => {
    if (!lista) return;
    const nueva = [...lista];
    [nueva[i], nueva[i + paso]] = [nueva[i + paso], nueva[i]];
    guardar(nueva, 'Orden guardado');
  };

  const quitar = (d: Destacado) => {
    if (!lista || !confirm(`¿Quitar a ${d.nombre} de la galería?`)) return;
    guardar(lista.filter(x => x.id !== d.id), 'Cliente quitado');
  };

  const deslizador = (etiqueta: string, clave: keyof Encuadre, min: number, max: number) => borrador?.img && (
    <label className="block text-[11px] text-zinc-400">{etiqueta}
      <input type="range" min={min} max={max} step={0.01} value={borrador.encuadre[clave]}
        onChange={e => setBorrador(b => b && { ...b, encuadre: { ...b.encuadre, [clave]: Number(e.target.value) } })}
        className="w-full accent-red-600" />
    </label>
  );

  return (
    <section className="tarjeta-vidrio rounded-3xl p-5">
      <h2 className="text-lg font-black text-white">Clientes destacados</h2>
      <p className="text-xs text-zinc-400 mt-1 mb-4">
        La galería de la página principal. Publica solo fotos de clientes que dieron permiso.
      </p>

      {borrador ? (
        <form onSubmit={enviar} className="space-y-3">
          <div className="flex gap-3">
            <div className="w-32 flex-shrink-0">
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-zinc-900 aspect-[4/5]">
                {borrador.img ? (
                  <canvas ref={lienzo} width={ANCHO} height={ALTO} className="w-full h-full" />
                ) : borrador.foto ? (
                  <img src={borrador.foto} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-[11px] text-zinc-500 text-center px-2">Sin foto</span>
                )}
              </div>
              <label className="mt-2 block text-center text-xs font-bold text-white py-2 rounded-xl bg-red-700 hover:bg-red-600 transition-colors cursor-pointer">
                {borrador.img || borrador.foto ? 'Cambiar foto' : 'Elegir foto'}
                <input type="file" accept="image/*" className="sr-only" onChange={e => elegirFoto(e.target.files?.[0])} />
              </label>
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              {borrador.img ? (
                <>
                  <p className="text-[11px] text-zinc-500">Acomoda la foto:</p>
                  {deslizador('Acercar', 'zoom', 1, 3)}
                  {deslizador('Mover a los lados', 'x', 0, 1)}
                  {deslizador('Mover arriba / abajo', 'y', 0, 1)}
                </>
              ) : (
                <p className="text-[11px] text-zinc-500 leading-relaxed">De preferencia una foto vertical, con buena luz y sin letras encima. Después de elegirla puedes acomodarla.</p>
              )}
            </div>
          </div>
          <label className="block text-[11px] text-zinc-400">Nombre
            <input type="text" required maxLength={40} placeholder="Ej: Vidal Montepeque" value={borrador.nombre}
              onChange={e => setBorrador(b => b && { ...b, nombre: e.target.value })} className={campo} />
          </label>
          <label className="block text-[11px] text-zinc-400">A qué se dedica (opcional)
            <input type="text" maxLength={60} placeholder="Ej: Jugador de Los Cremas" value={borrador.detalle}
              onChange={e => setBorrador(b => b && { ...b, detalle: e.target.value })} className={campo} />
          </label>
          <label className="block text-[11px] text-zinc-400">Instagram (opcional)
            <input type="text" maxLength={60} placeholder="@usuario" autoCapitalize="none" autoCorrect="off" value={borrador.instagram}
              onChange={e => setBorrador(b => b && { ...b, instagram: e.target.value })} className={campo} />
          </label>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setBorrador(null)} disabled={guardando}
              className="flex-1 py-3 rounded-xl font-bold text-sm vidrio-suave text-zinc-300 hover:text-white transition-colors">Cancelar</button>
            <button type="submit" disabled={guardando}
              className="flex-[2] py-3 rounded-xl font-bold text-sm bg-red-700 text-white hover:bg-red-600 transition-colors disabled:opacity-60">
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      ) : !lista ? (
        <p className="text-sm text-zinc-500 animate-pulse">Cargando...</p>
      ) : (
        <>
          {lista.length === 0 && <p className="text-sm text-zinc-500 text-center py-3">Todavía no hay clientes en la galería.</p>}
          <ul className="space-y-2 mb-3">
            {lista.map((d, i) => (
              <li key={d.id} className="flex items-center gap-3 p-2 pr-3 rounded-2xl vidrio-suave">
                <img src={d.foto} alt="" className="w-12 h-15 aspect-[4/5] rounded-xl object-cover flex-shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-white truncate">{d.nombre}</span>
                  {d.detalle && <span className="block text-[11px] text-zinc-400 truncate">{d.detalle}</span>}
                  {d.instagram && <span className="block text-[11px] text-zinc-500 truncate">@{d.instagram}</span>}
                </span>
                <span className="flex flex-col gap-1">
                  <button aria-label="Subir" onClick={() => mover(i, -1)} disabled={guardando || i === 0} className={boton}>↑</button>
                  <button aria-label="Bajar" onClick={() => mover(i, 1)} disabled={guardando || i === lista.length - 1} className={boton}>↓</button>
                </span>
                <span className="flex flex-col gap-1">
                  <button onClick={() => editar(d)} disabled={guardando} className={boton}>Editar</button>
                  <button onClick={() => quitar(d)} disabled={guardando} className={boton}>Quitar</button>
                </span>
              </li>
            ))}
          </ul>
          <button onClick={() => setBorrador({ ...vacio })} disabled={guardando || lista.length >= MAX_DESTACADOS}
            className="w-full py-3 rounded-xl font-bold text-sm bg-red-700 text-white hover:bg-red-600 transition-colors disabled:opacity-50">
            {lista.length >= MAX_DESTACADOS ? `Máximo ${MAX_DESTACADOS} clientes` : '+ Agregar cliente'}
          </button>
        </>
      )}
    </section>
  );
}
