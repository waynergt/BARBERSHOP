// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore/lite"; // versión ligera: solo leer/escribir citas

// Your web app's Firebase configuration
const firebaseConfig = {
  // A la izquierda: Lo que Firebase espera
  // A la derecha: Lo que Vite lee del archivo .env
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID
};

// Initialize Firebase
export const app = initializeApp(firebaseConfig);

// Inicializamos la base de datos y la exportamos
export const db = getFirestore(app);

// Modo de prueba local (npm run dev:emulador): usa el emulador, NUNCA los datos reales.
export const MODO_EMULADOR = import.meta.env.VITE_EMULADOR === "true";
if (MODO_EMULADOR) connectFirestoreEmulator(db, "127.0.0.1", 8080);
// Analytics se carga DESPUÉS de que la página ya se mostró, para no hacer más lenta la primera carga.
if (typeof window !== "undefined" && !MODO_EMULADOR) {
  const cargarAnalytics = () =>
    import("firebase/analytics").then(({ getAnalytics, isSupported }) =>
      isSupported().then(ok => { if (ok) getAnalytics(app); })
    ).catch(() => { /* sin analytics no pasa nada */ });
  if ("requestIdleCallback" in window) requestIdleCallback(cargarAnalytics);
  else setTimeout(cargarAnalytics, 2000);
}