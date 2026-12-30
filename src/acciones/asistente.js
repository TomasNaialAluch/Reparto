// Hablarle al asistente del servidor (functions/src/asistente.js).
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
/** `{ mensajes, pantalla, motor }` → `{ texto, acciones }`. Las acciones son tarjetas: nada se guarda hasta confirmarlas. */
export const preguntar = async (datos) => (await chatAsistente(datos)).data;
