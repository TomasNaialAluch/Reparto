// Hablarle al asistente del servidor (functions/src/asistente.js).
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
/** `{ mensajes, pantalla, motor }` → `{ texto, acciones }`. Las acciones son tarjetas: nada se guarda hasta confirmarlas. */
export const preguntar = async (datos) => (await chatAsistente(datos)).data;

const MAX_ESPERA = 120000;
/**
 * Lo mismo, pero avisando a medida que hay algo: `alAvanzar({ paso })` o `alAvanzar({ acciones })`. La tarjeta se ve apenas
 * está armada, sin esperar a que la IA termine de redactar. Lo que devuelve al final trae todo.
 */
export const preguntarEnVivo = async (datos, alAvanzar) => {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), MAX_ESPERA);
  try {
    const { stream, data } = await chatAsistente.stream(datos, { signal: corte.signal });
    data.catch(() => {}); // si se corta, el error sale por el stream: que no quede otro suelto
    for await (const algo of stream) alAvanzar(algo);
    return await data;
  } catch (e) {
    if (corte.signal.aborted) throw Object.assign(new Error('Tardé demasiado en contestar.'), { code: 'functions/deadline-exceeded' });
    throw e;
  } finally { clearTimeout(reloj); }
};

const interpretarAudio = httpsCallable(functions, 'interpretarAudio', { timeout: 60000 });
/** Una nota de audio, `{ audio, mime }` → `{ texto }` con lo que dijo. No guarda el audio ni hace nada con lo dicho. */
export const interpretar = async (nota) => (await interpretarAudio(nota)).data;

/** Al abrir la app: que el servidor ya esté despierto cuando se pida algo. Si falla no importa. */
export const despertar = () => Promise.allSettled([chatAsistente({ despertar: true }), interpretarAudio({ despertar: true })]);
