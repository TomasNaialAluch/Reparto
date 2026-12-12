// Asistente de IA de Mi Reparto. La lógica de las herramientas está en ../agente.js.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineString } from 'firebase-functions/params';
import { FieldValue } from 'firebase-admin/firestore';
import { ejecutarAgente, resolverAccion } from '../agente.js';
import { db } from './datos.js';
import { GUIA } from './guia.js';
import { crearModeloVertex } from './modeloAsistente.js';
import { agregarConsulta, motorValido, MOTORES, resumirMes, sumarUso, TOKENS_CERO } from './motores.js';

// Cuentas de Google que pueden usar el asistente, separadas por coma (functions/.env).
// Vacía = no entra nadie.
const ASISTENTE_CORREOS = defineString('ASISTENTE_CORREOS', { default: '' });
// Tope de consultas por día, para que el costo no se dispare.
const MAX_POR_DIA = 100;

const exigirAcceso = (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
  const { email, email_verified: verificado } = request.auth.token;
  const permitidos = ASISTENTE_CORREOS.value().split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
  if (!email || !verificado || !permitidos.includes(email.toLowerCase())) {
    throw new HttpsError('permission-denied', 'Esta cuenta no tiene acceso al asistente. Entrá con tu cuenta de Google autorizada.');
  }
  return request.auth.uid;
};

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
// Un documento por mes, compartido por todo el equipo.
const refMes = (fecha) => db.collection('asistente_consumo').doc(fecha.slice(0, 7));

// Si falla el registro, el usuario igual recibe su respuesta.
const registrarGasto = async (motor, modelo, tokens) => {
  if (!tokens.entrada && !tokens.salida) return;
  const fecha = hoy();
  try {
    await db.runTransaction(async (t) => {
      const ref = refMes(fecha);
      t.set(ref, agregarConsulta((await t.get(ref)).data(), { motor, modelo, tokens, fecha }));
    });
  } catch (err) {
    console.error('registrarGasto', err);
  }
};

const contarConsulta = async () => {
  const dia = hoy();
  const ref = db.collection('asistente_uso').doc(dia);
  await db.runTransaction(async (t) => {
    const usadas = (await t.get(ref)).data()?.consultas || 0;
    if (usadas >= MAX_POR_DIA) {
      throw new HttpsError('resource-exhausted', 'Hoy ya se llegó al máximo de consultas. Mañana vuelve a andar.');
    }
    t.set(ref, { consultas: usadas + 1 }, { merge: true });
  });
};

export const chatAsistente = onCall(
  { timeoutSeconds: 120, memory: '512MiB', maxInstances: 5 },
  async (request) => {
    const uid = exigirAcceso(request);
    const { mensajes, pantalla } = request.data || {};
    const motor = motorValido(request.data?.motor);
    if (!Array.isArray(mensajes) || !mensajes.length) {
      throw new HttpsError('invalid-argument', 'Faltan los mensajes.');
    }
    await contarConsulta();
    let ultimoError;
    for (const modelo of MOTORES[motor].modelos) {
      let tokens = TOKENS_CERO;
      try {
        return await ejecutarAgente({
          db, uid, mensajes, FieldValue, pantalla,
          guia: GUIA,
          soloLectura: true,
          crearModelo: crearModeloVertex({ modelo, alUsar: (uso) => { tokens = sumarUso(tokens, uso); } }),
        });
      } catch (err) {
        ultimoError = err;
        if ((err?.status || err?.code) !== 404) break; // solo se prueba otro modelo si este no existe
      } finally {
        await registrarGasto(motor, modelo, tokens); // lo gastado se cuenta aunque falle
      }
    }
    console.error('chatAsistente', ultimoError);
    throw new HttpsError('internal', 'No pude procesar tu mensaje. Probá de nuevo en un momento.');
  }
);

export const confirmarAccion = onCall({ timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
  const uid = exigirAcceso(request);
  const { accionId, aceptar } = request.data || {};
  if (typeof accionId !== 'string' || !accionId) throw new HttpsError('invalid-argument', 'Falta el cambio.');
  try {
    return await resolverAccion({ db, uid, accionId, aceptar: aceptar === true, FieldValue });
  } catch (err) {
    console.error('confirmarAccion', err);
    throw new HttpsError('internal', 'No pude aplicar el cambio.');
  }
});

export const consumoAsistente = onCall({ timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
  exigirAcceso(request);
  const fecha = hoy();
  return resumirMes((await refMes(fecha).get()).data(), fecha);
});
