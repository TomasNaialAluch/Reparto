'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { ejecutarAgente, resolverAccion } = require('./agente');

initializeApp();
const db = getFirestore();

// La clave vive en el servidor: firebase functions:secrets:set GEMINI_API_KEY
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const MODELO = 'gemini-2.5-flash';

const exigirLogin = (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
  return request.auth.uid;
};

exports.chatAsistente = onCall(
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

exports.confirmarAccion = onCall({ timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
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
