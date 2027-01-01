// Lo que necesita la app instalada del chofer (repo Latrinidadcortes, app-chofer/) y no las páginas.
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { clearIndexedDbPersistence, terminate, waitForPendingWrites } from 'firebase/firestore';
import app, { auth, db } from '../firebase/config';
import { mailDeIngreso } from '../utils/usuarioEquipo';

export const entrarConClave = (usuario, clave) => signInWithEmailAndPassword(auth, mailDeIngreso(usuario), clave);

/** ¿Queda algo anotado sin mandar? Espera un momento por si está saliendo. */
export const haySinMandar = (esperarMs = 2500) => Promise.race([
  waitForPendingWrites(db).then(() => false, () => true),
  new Promise((r) => { setTimeout(() => r(true), esperarMs); }),
]);

/** Cierra la sesión y borra del celular lo guardado. Con algo sin mandar no sale: se perdería. */
export const salirDeLaApp = async () => {
  if (await haySinMandar()) throw new Error('sin-mandar');
  await signOut(auth);
  await terminate(db);
  await clearIndexedDbPersistence(db).catch(() => {});
};

const valor = (v) => (v === null || v === undefined ? { nullValue: null } : typeof v === 'number' ? { doubleValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) });

/**
 * Lo mismo que guardarPosicion, como un pedido web suelto: en segundo plano Android frena lo que manda la página, así que la app
 * lo manda con el sistema. Pasa por las mismas reglas de la base. `base`: otra dirección, para la base de prueba.
 */
export const pedidoDePosicion = async (repartoId, posicion, base = 'https://firestore.googleapis.com') => {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('sin sesión');
  const raiz = `projects/${app.options.projectId}/databases/(default)/documents`;
  return {
    url: `${base}/v1/${raiz}:commit`,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    data: { writes: [{
      update: { name: `${raiz}/chofer_ubicaciones/${repartoId}`, fields: Object.fromEntries(Object.entries(posicion).map(([k, v]) => [k, valor(v)])) },
      updateTransforms: [{ fieldPath: 'ts', setToServerValue: 'REQUEST_TIME' }],
    }] },
  };
};
