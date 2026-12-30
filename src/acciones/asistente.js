// Hablarle al asistente del servidor (functions/src/asistente.js).
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
/** `{ mensajes, pantalla, motor }` → `{ texto, acciones }`. Las acciones son tarjetas: nada se guarda hasta confirmarlas. */
export const preguntar = async (datos) => (await chatAsistente(datos)).data;

const interpretarAudio = httpsCallable(functions, 'interpretarAudio', { timeout: 60000 });
/** Una nota de audio, `{ audio, mime }` → `{ texto }` con lo que dijo. No guarda el audio ni hace nada con lo dicho. */
export const interpretar = async (nota) => (await interpretarAudio(nota)).data;
