// src/components/Login.tsx
// Inicio de sesión del barbero con Firebase Authentication (usuario + contraseña).
// La contraseña YA NO está en el código: se administra en la consola de Firebase.
// El barbero escribe solo su USUARIO (ej. "josue"); por dentro se convierte en
// "josue@jbarber.app", que es como se crea la cuenta en Firebase (ese correo no necesita existir).
import { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { toast } from 'sonner';
import { auth } from '../firebase/auth';
import FondoBarberia from './FondoBarberia';

const DOMINIO_USUARIOS = 'jbarber.app';

/** "Josue " -> "josue@jbarber.app" (si ya escribió un correo completo, se respeta) */
const usuarioACorreo = (usuario: string) => {
  const limpio = usuario.trim().toLowerCase();
  return limpio.includes('@') ? limpio : `${limpio}@${DOMINIO_USUARIOS}`;
};

export default function Login() {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [entrando, setEntrando] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setEntrando(true);
    try {
      await signInWithEmailAndPassword(auth, usuarioACorreo(usuario), password);
      // AdminApp detecta la sesión sola y muestra el panel
    } catch (err) {
      const code = (err as { code?: string }).code ?? '';
      console.error('Error de inicio de sesión:', code, err);
      const mensajes: Record<string, string> = {
        'auth/invalid-credential': 'Usuario o contraseña incorrectos',
        'auth/wrong-password': 'Usuario o contraseña incorrectos',
        'auth/user-not-found': 'Usuario o contraseña incorrectos',
        'auth/invalid-email': 'Ese usuario no es válido (sin espacios ni símbolos raros)',
        'auth/user-disabled': 'Esta cuenta está desactivada',
        'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos.',
        'auth/network-request-failed': 'Sin conexión a internet.',
        // Errores de configuración (no son culpa del usuario):
        'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'Error de configuración: la clave de Firebase (VITE_FIREBASE_API_KEY) no es válida.',
        'auth/invalid-api-key': 'Error de configuración: la clave de Firebase (VITE_FIREBASE_API_KEY) no es válida.',
        'auth/operation-not-allowed': 'Error de configuración: activa "Email/Password" en Firebase Authentication.',
        'auth/unauthorized-domain': 'Error de configuración: este dominio no está autorizado en Firebase Authentication.',
      };
      const msg = mensajes[code] ?? `No se pudo iniciar sesión (${code || 'error desconocido'})`;
      setError(msg);
      toast.error('Acceso denegado');
    } finally {
      setEntrando(false);
    }
  };

  return (
    <div className="min-h-dvh relative flex items-center justify-center p-4 font-sans">
      <FondoBarberia />
      <div className="entrar-zoom relative z-10 vidrio-liquido vidrio-solido p-8 rounded-[2rem] w-full max-w-sm">
        <h2 className="text-xl font-bold text-white mb-6 text-center">Acceso Administrativo</h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Usuario"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            className="vidrio-suave w-full text-white p-3.5 rounded-2xl focus:border-red-600 outline-none transition-colors placeholder:text-zinc-500"
            autoFocus
          />
          <input
            type="password"
            placeholder="Contraseña"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="vidrio-suave w-full text-white p-3.5 rounded-2xl focus:border-red-600 outline-none transition-colors placeholder:text-zinc-500"
          />
          {error && <p className="text-red-500 text-sm text-center">{error}</p>}

          <button
            type="submit"
            disabled={entrando}
            className="boton-brillo w-full bg-gradient-to-r from-red-700 to-red-600 text-white font-bold py-3.5 rounded-2xl hover:from-red-600 hover:to-red-500 transition-colors shadow-lg shadow-red-900/40 disabled:opacity-60 disabled:cursor-wait"
          >
            {entrando ? 'Entrando...' : 'Ingresar'}
          </button>

          <a href="/" className="block text-center text-zinc-500 text-sm py-2 hover:text-zinc-300">
            ← Volver a la web
          </a>
        </form>
      </div>
    </div>
  );
}
