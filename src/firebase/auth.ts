// Autenticación del barbero (solo la usa el panel de admin, por eso va en un archivo aparte
// y no se descarga en la página de reservas).
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { app, MODO_EMULADOR } from "./config";

export const auth = getAuth(app);
if (MODO_EMULADOR) connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
