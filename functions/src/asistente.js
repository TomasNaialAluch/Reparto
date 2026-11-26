// Asistente de IA de Home AI (Chat IA). La lógica de las herramientas está en ../agente.js.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { FieldValue } from 'firebase-admin/firestore';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ejecutarAgente, resolverAccion } from '../agente.js';
import { db } from './datos.js';

// La clave vive en el servidor: firebase functions:secrets:set GEMINI_API_KEY
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const MODELO = 'gemini-2.5-flash';

const exigirLogin = (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
  return request.auth.uid;
};

export const chatAsistente = onCall(
  { secrets: [GEMINI_API_KEY], timeoutSeconds: 120, memory: '512MiB', maxInstances: 5 },
  async (request) => {
    const uid = exigirLogin(request);
    const mensajes = request.data?.mensajes;
    if (!Array.isArray(mensajes) || !mensajes.length) {
      throw new HttpsError('invalid-argument', 'Faltan los mensajes.');
    }
    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY.value());
    const crearModelo = ({ systemInstruction, functionDeclarations }) =>
      genAI.getGenerativeModel({
        model: MODELO,
        systemInstruction,
        tools: [{ functionDeclarations }],
      });
    try {
      return await ejecutarAgente({ db, crearModelo, uid, mensajes, FieldValue });
    } catch (err) {
      console.error('chatAsistente', err);
      throw new HttpsError('internal', 'No pude procesar tu mensaje. Probá de nuevo en un momento.');
    }
  }
);

export const confirmarAccion = onCall({ timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
  const uid = exigirLogin(request);
  const { accionId, aceptar } = request.data || {};
  if (typeof accionId !== 'string' || !accionId) throw new HttpsError('invalid-argument', 'Falta el cambio.');
  try {
    return await resolverAccion({ db, uid, accionId, aceptar: aceptar === true, FieldValue });
  } catch (err) {
    console.error('confirmarAccion', err);
    throw new HttpsError('internal', 'No pude aplicar el cambio.');
  }
});
