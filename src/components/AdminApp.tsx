// Puerta del panel: muestra el login o el panel según la sesión de Firebase.
// Quién es admin lo deciden las reglas de Firestore (colección "admins"), no el navegador.
import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '../firebase/auth';
import Login from './Login';
import { borrarCachePanel } from '../services/cachePanel';
import AdminDashboard from './AdminDashboard';

export default function AdminApp() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  if (user === undefined) {
    return <div className="min-h-dvh bg-zinc-950 flex items-center justify-center text-zinc-500 text-sm">Cargando...</div>;
  }
  if (!user) return <Login />;

  // Al salir se borra la copia de las citas guardada en este dispositivo
  return <AdminDashboard onLogout={() => { borrarCachePanel(); signOut(auth); }} />;
}
