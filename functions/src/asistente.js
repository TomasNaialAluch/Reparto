// Asistente de IA de Mi Reparto. La lógica de las herramientas está en ../agente.js.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { ejecutarAgente, resolverAccion } from '../agente.js';
import { db } from './datos.js';
import { permisosDe } from './equipo.js';
import { AudioInvalido, interpretar } from './interpretarAudio.js';
import { crearModeloVertex, crearTranscriptorVertex } from './modeloAsistente.js';
import { agregarConsulta, motorValido, MOTORES, resumirMes, sumarUso, TOKENS_CERO } from './motores.js';

// Tope de consultas por día, para que el costo no se dispare.
const MAX_POR_DIA = 100;
const MAX_AUDIOS_POR_DIA = 100; // aparte: cada nota de audio después hace, además, su consulta al chat

/** Entra cualquiera del equipo dentro de su horario; qué puede ver y hacer depende de sus permisos (los mismos de la página). */
const exigirAcceso = async (request) => {
  const { permisos, enHorario } = await permisosDe(request, { mensaje: 'Esta cuenta no tiene acceso al asistente.' });
  if (enHorario === false) throw new HttpsError('permission-denied', 'Estás fuera de tu horario.');
  return { uid: request.auth.uid, permisos };
};

/** Cotización de hoy, de la misma fuente que la pantalla Dólar. */
const buscarDolar = async () => {
  const r = await fetch('https://dolarapi.com/v1/dolares', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`dolarapi ${r.status}`);
  return r.json();
};

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
// Un documento por mes, compartido por todo el equipo.
const refMes = (fecha) => db.collection('asistente_consumo').doc(fecha.slice(0, 7));

// Si falla el registro, el usuario igual recibe su respuesta.
const registrarGasto = async (motor, modelo, tokens, cuenta = 1) => {
  if (!tokens.entrada && !tokens.salida) return;
  const fecha = hoy();
  try {
    await db.runTransaction(async (t) => {
      const ref = refMes(fecha);
      t.set(ref, agregarConsulta((await t.get(ref)).data(), { motor, modelo, tokens, fecha, cuenta }));
    });
  } catch (err) {
    console.error('registrarGasto', err);
  }
};

const contarConsulta = async (campo = 'consultas', maximo = MAX_POR_DIA) => {
  const dia = hoy();
  const ref = db.collection('asistente_uso').doc(dia);
  await db.runTransaction(async (t) => {
    const usadas = (await t.get(ref)).data()?.[campo] || 0;
    if (usadas >= maximo) {
      throw new HttpsError('resource-exhausted', campo === 'audios' ? 'Hoy ya se llegó al máximo de audios. Podés seguir escribiendo.' : 'Hoy ya se llegó al máximo de consultas. Mañana vuelve a andar.');
    }
    t.set(ref, { [campo]: usadas + 1 }, { merge: true });
  });
};

export const chatAsistente = onCall(
  { timeoutSeconds: 120, memory: '512MiB', maxInstances: 5 },
  async (request, response) => {
    const inicio = Date.now();
    const { uid, permisos } = await exigirAcceso(request);
    // La app lo llama al abrirse: el servidor ya queda despierto para el primer pedido. No usa la IA ni cuenta como consulta.
    if (request.data?.despertar) return { ok: true };
    const { mensajes, pantalla } = request.data || {};
    const tiempos = [];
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
          permisos, buscarDolar,
          vistas: request.data?.vistas === true,
          alAvanzar: (algo) => { if (request.acceptsStreaming) response.sendChunk(algo); },
          alMedir: (t) => tiempos.push(`${t.que} ${t.ms}`),
          soloLectura: true, // sin proponer_cambio (escritura suelta): todo pasa por las acciones del árbol
          crearModelo: crearModeloVertex({ modelo, alUsar: (uso) => { tokens = sumarUso(tokens, uso); } }),
        });
      } catch (err) {
        ultimoError = err;
        if ((err?.status || err?.code) !== 404) break; // solo se prueba otro modelo si este no existe
      } finally {
        await registrarGasto(motor, modelo, tokens); // lo gastado se cuenta aunque falle
        // Solo qué se hizo y cuánto tardó (ms): nada de lo que se habló.
        console.log('chatAsistente tiempos', JSON.stringify({ total: Date.now() - inicio, modelo, entrada: tokens.entrada, tiempos }));
      }
    }
    console.error('chatAsistente', ultimoError);
    throw new HttpsError('internal', 'No pude procesar tu mensaje. Probá de nuevo en un momento.');
  }
);

/**
 * Pasa a texto una nota de audio: { audio: base64, mime } → { texto }. Es la misma para la página y la app de gerentes.
 * Siempre con el motor barato, que alcanza para escuchar. El audio no se guarda.
 */
export const interpretarAudio = onCall({ timeoutSeconds: 60, memory: '512MiB', maxInstances: 5 }, async (request) => {
  const inicio = Date.now();
  const { permisos } = await exigirAcceso(request);
  if (request.data?.despertar) return { ok: true };
  const { audio, mime } = request.data || {};
  let ultimoError;
  let contado = false;
  for (const modelo of MOTORES.rapido.modelos) {
    let tokens = TOKENS_CERO;
    const transcriptor = crearTranscriptorVertex({ modelo, alUsar: (uso) => { tokens = sumarUso(tokens, uso); } });
    try {
      const r = await interpretar({
        db, permisos, audio, mime,
        // Se cuenta recién cuando el audio sirve y va a gastar.
        transcribir: async (nota) => { if (!contado) { await contarConsulta('audios', MAX_AUDIOS_POR_DIA); contado = true; } return transcriptor(nota); },
      });
      console.log('interpretarAudio tiempos', JSON.stringify({ total: Date.now() - inicio, modelo }));
      return r;
    } catch (err) {
      if (err instanceof HttpsError) throw err;
      if (err instanceof AudioInvalido) throw new HttpsError('invalid-argument', err.message);
      ultimoError = err;
      if ((err?.status || err?.code) !== 404) break;
    } finally {
      await registrarGasto('rapido', modelo, tokens, 0);
    }
  }
  console.error('interpretarAudio', ultimoError?.status || '', ultimoError?.message);
  throw new HttpsError('internal', 'No pude escuchar el audio. Probá de nuevo o escribilo.');
});

export const confirmarAccion = onCall({ timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
  const { uid, permisos } = await exigirAcceso(request);
  if (!permisos.includes('gerente')) throw new HttpsError('permission-denied', 'Eso lo confirma un gerente.');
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
  await exigirAcceso(request);
  const fecha = hoy();
  return resumirMes((await refMes(fecha).get()).data(), fecha);
});
