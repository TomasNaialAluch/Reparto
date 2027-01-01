// Firebase Configuration for React
import { initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore, initializeFirestore, persistentLocalCache, persistentSingleTabManager } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { getStorage } from 'firebase/storage';
import { connectAuthEmulator, getAuth, signInAnonymously, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

// Versión de prueba (VITE_PRUEBA): usa OTRA base, nunca la real. Vale "emulador" (la base corre en esta compu) o los
// datos de un proyecto de Firebase aparte, en JSON. Ver README-VERSION-DE-PRUEBA.md.
const PRUEBA = import.meta.env.VITE_PRUEBA || '';
export const ES_PRUEBA = !!PRUEBA;
const EMULADOR = PRUEBA === 'emulador';

// Firebase Configuration
const REAL = {
  apiKey: "AIzaSyDXnnN0kwZxmcPZjO8IRgoCm6cP89Lmk0E",
  authDomain: "mireparto-14d64.firebaseapp.com",
  projectId: "mireparto-14d64",
  storageBucket: "mireparto-14d64.firebasestorage.app",
  messagingSenderId: "1013979230857",
  appId: "1:1013979230857:web:265c727117a25c9ee10c58",
  measurementId: "G-V5DMOLCZEL"
};
const configDePrueba = () => (EMULADOR ? { apiKey: 'prueba', projectId: 'demo-prueba', storageBucket: 'demo-prueba.appspot.com' } : JSON.parse(PRUEBA));
const firebaseConfig = ES_PRUEBA ? configDePrueba() : REAL;
// Si alguien pone por error los datos reales, la versión de prueba no arranca.
if (ES_PRUEBA && (!firebaseConfig.projectId || firebaseConfig.projectId === REAL.projectId)) throw new Error('La versión de prueba no puede usar la base real.');

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
// La app instalada del chofer guarda en el celular lo que lee y lo que anota: si se queda sin señal y se cierra, sale al volver
// a abrirla. En las páginas no, para no dejar datos del negocio en una compu compartida.
export const GUARDA_EN_EL_APARATO = import.meta.env.VITE_APP_CHOFER === '1';
export const db = GUARDA_EN_EL_APARATO
  ? initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentSingleTabManager({ forceOwnership: true }) }) })
  : getFirestore(app);
export const auth = getAuth(app);
export const functions = getFunctions(app);
// Comprobantes de pago que mandan los clientes por WhatsApp (solo lectura desde la página: ver storage.rules).
export const storage = getStorage(app);

if (EMULADOR) {
  // Desde el celular se entra con la dirección de la compu: la base está en esa misma dirección.
  const compu = import.meta.env.VITE_PRUEBA_COMPU || window.location.hostname;
  connectAuthEmulator(auth, `http://${compu}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, compu, 8080);
  connectFunctionsEmulator(functions, compu, 5001);
}

// Solo en el servidor de desarrollo y si se pide: usar las funciones que corren en esta compu.
if (!ES_PRUEBA && import.meta.env.DEV && import.meta.env.VITE_FUNCIONES_LOCALES) {
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

// Configurar el idioma para mensajes de error en español
auth.languageCode = 'es';

// Forzar configuración de dominio autorizado para desarrollo
if (window.location.hostname === 'localhost') {
  auth.settings.appVerificationDisabledForTesting = true;
}

// Initialize anonymous authentication
export const initAuth = async () => {
  try {
    // Temporalmente deshabilitado para debug
    // await signInAnonymously(auth);
  } catch (error) {
    console.warn('⚠️ Error en autenticación (continuando sin auth):', error.message);
    // Continuar sin autenticación para desarrollo
  }
};

// Función para inicializar Firebase en la aplicación
export const initializeFirebase = async () => {
  try {
    await initAuth();
    return true;
  } catch (error) {
    console.error('❌ Error al inicializar Firebase:', error);
    return false;
  }
};

export default app;
