import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { lazy, Suspense } from 'react';
import { useTema } from './hooks/useTema';

import BookingBarber from './components/BookingBarber';
// El panel solo lo usa el barbero: se descarga aparte (con Firebase Auth), así los clientes cargan menos.
const AdminApp = lazy(() => import('./components/AdminApp'));

const Cargando = () => (
  <div className="min-h-dvh bg-zinc-950 flex items-center justify-center text-zinc-500 text-sm">Cargando...</div>
);

// Los avisos siguen el tema de la página pública; el panel siempre es oscuro
function Avisos() {
  const tema = useTema();
  const enPanel = useLocation().pathname.startsWith('/admin');
  return <Toaster position="top-center" richColors theme={enPanel || tema === 'oscuro' ? 'dark' : 'light'} />;
}

function App() {
  return (
    <BrowserRouter>
      {/* El Toaster siempre visible en todas las páginas */}
      <Avisos />

      <Suspense fallback={<Cargando />}>
        <Routes>
          {/* La Barbería (Página Principal) */}
          <Route path="/" element={<BookingBarber />} />

          {/* Panel del barbero: muestra el login si no hay sesión */}
          <Route path="/admin" element={<AdminApp />} />

          {/* Enlaces viejos */}
          <Route path="/login" element={<Navigate to="/admin" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
