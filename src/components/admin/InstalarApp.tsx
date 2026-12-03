// Ajustes → Instalar el panel como app en el celular (ícono propio, se abre sin barra del navegador).
// Usa navigator.install() si existe; si no, el aviso "beforeinstallprompt" de Chrome/Edge (Android y PC).
// iPhone no tiene botón de instalar: ahí se explica cómo agregarlo desde Safari.
import { useEffect, useState } from 'react';

type AvisoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
declare global {
  interface Window { __avisoInstalar?: AvisoInstalar }
  interface Navigator { install?: () => Promise<void>; standalone?: boolean }
}

const yaInstalada = () =>
  window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const soportaInstall = () => typeof navigator.install === 'function';

export default function InstalarApp() {
  const [aviso, setAviso] = useState<AvisoInstalar | undefined>(() => window.__avisoInstalar);
  const [estado, setEstado] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const listo = () => setAviso(window.__avisoInstalar);
    const instalada = () => { setAviso(undefined); setEstado('¡Listo! Ya tienes el panel como app.'); };
    window.addEventListener('app-instalable', listo);
    window.addEventListener('appinstalled', instalada);
    return () => { window.removeEventListener('app-instalable', listo); window.removeEventListener('appinstalled', instalada); };
  }, []);

  const instalar = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      if (soportaInstall()) {
        await navigator.install!();            // directo en el click: necesita el toque del usuario
        setEstado('Panel instalado (o abierto).');
      } else if (aviso) {
        const evento = aviso;                  // el aviso solo se puede usar una vez
        window.__avisoInstalar = undefined;
        setAviso(undefined);
        await evento.prompt();
        const { outcome } = await evento.userChoice;
        setEstado(outcome === 'accepted' ? '¡Listo! Busca el ícono "JBarber Panel".' : 'Instalación cancelada.');
      }
    } catch (e) {
      setEstado((e as Error).name === 'AbortError' ? 'Instalación cancelada.' : 'No se pudo instalar.');
      if ((e as Error).name !== 'AbortError') console.error(e);
    } finally {
      setOcupado(false);
    }
  };

  const puedeBoton = soportaInstall() || !!aviso;

  return (
    <section className="tarjeta-vidrio rounded-3xl p-5">
      <div className="flex items-center gap-4">
        <img src="/icons/panel-192.png" alt="" className="w-14 h-14 rounded-2xl border border-white/10" />
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-black text-white">Panel como app</h2>
          <p className="text-xs text-zinc-400 mt-0.5">Tenlo en tu pantalla de inicio con su ícono y ábrelo de un toque, sin buscar la página.</p>
        </div>
      </div>

      {yaInstalada() ? (
        <p className="mt-4 text-sm text-emerald-300">✓ Ya estás usando el panel como app.</p>
      ) : puedeBoton ? (
        <button type="button" onClick={instalar} aria-disabled={ocupado}
          className="boton-brillo mt-4 w-full py-3 rounded-xl font-bold text-sm bg-red-700 text-white hover:bg-red-600 transition-colors">
          Instalar en este dispositivo
        </button>
      ) : esIPhone() ? (
        <ol className="mt-4 text-sm text-zinc-300 space-y-1.5 list-decimal list-inside">
          <li>Abre esta página en <b>Safari</b>.</li>
          <li>Toca el botón <b>Compartir</b> (cuadro con flecha ↑).</li>
          <li>Elige <b>“Agregar a pantalla de inicio”</b> y luego <b>Agregar</b>.</li>
        </ol>
      ) : (
        <p className="mt-4 text-xs text-zinc-500">Si tu navegador lo permite, búscalo en su menú como “Instalar app” o “Agregar a pantalla de inicio”.</p>
      )}
      <p role="status" className="text-xs text-zinc-400 mt-2 min-h-4">{estado}</p>
    </section>
  );
}
