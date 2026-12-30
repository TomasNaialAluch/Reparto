// Prepara lo que cambia cada día en el modo publicidad de la segunda pantalla: el clima de la semana y las noticias.
// Corre sola a la madrugada y deja todo en `pantalla_publicidad/hoy`; la pantalla solo lee ese documento.
// Las noticias se resumen una vez por día (una sola consulta a Gemini). El segundo horario actualiza el clima y,
// si a la madrugada no se pudo, prueba otra vez con las noticias.
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions/v2';
import { getFirestore } from 'firebase-admin/firestore';
import { GoogleGenAI } from '@google/genai';
import { REGION } from './config.js';
import { MOTORES } from './motores.js';
import { FUENTES, INSTRUCCIONES, URL_CLIMA, armarPedido, diaArgentina, elegirCandidatas, interpretarNoticias, leerRss, resumirClima } from './publicidadDatos.js';

// met.no pide que cada programa se identifique.
const AGENTE = 'pantalla-negocio/1.0';
const bajar = async (url, buscar) => {
  const r = await buscar(url, { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
};

const resumirConGemini = async (pedido) => {
  const ia = new GoogleGenAI({ vertexai: true, project: process.env.GCLOUD_PROJECT, location: 'global' });
  let ultimo;
  for (const model of MOTORES.rapido.modelos) {
    try {
      const r = await ia.models.generateContent({
        model, contents: pedido,
        config: { systemInstruction: INSTRUCCIONES, temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 4096 },
      });
      return r.text;
    } catch (e) {
      ultimo = e;
      if ((e?.status || e?.code) !== 404) throw e;
    }
  }
  throw ultimo;
};

/** Devuelve solo lo que se pudo preparar: lo que falla no pisa lo anterior, y la pantalla esconde lo viejo. */
export const prepararPublicidad = async ({ ahora, anterior, buscar = fetch, resumir = resumirConGemini, avisar = () => {} }) => {
  const nuevo = {};
  const clima = async () => {
    const c = resumirClima(await (await bajar(URL_CLIMA, buscar)).json(), ahora);
    if (c) nuevo.clima = c;
  };
  const noticias = async () => {
    const hoy = diaArgentina(ahora);
    if (anterior?.noticias?.fecha === hoy) return;
    const bajadas = await Promise.allSettled(FUENTES.map(async (f) => leerRss(await (await bajar(f.url, buscar)).text(), f.nombre, ahora)));
    bajadas.forEach((b, i) => { if (b.status === 'rejected') avisar(FUENTES[i].nombre, b.reason); });
    const notas = elegirCandidatas(bajadas.map((b) => (b.status === 'fulfilled' ? b.value : [])));
    if (!notas.length) return;
    const items = interpretarNoticias(await resumir(armarPedido(notas)), notas);
    if (items.length) nuevo.noticias = { fecha: hoy, items };
  };
  await Promise.all([clima().catch((e) => avisar('clima', e)), noticias().catch((e) => avisar('noticias', e))]);
  return nuevo;
};

export const publicidadDelDia = onSchedule(
  { schedule: '30 3,9 * * *', timeZone: 'America/Argentina/Buenos_Aires', region: REGION, timeoutSeconds: 120, memory: '256MiB', maxInstances: 1 },
  async () => {
    const ref = getFirestore().doc('pantalla_publicidad/hoy');
    const nuevo = await prepararPublicidad({
      ahora: Date.now(), anterior: (await ref.get()).data(),
      avisar: (que, e) => logger.warn(`publicidad: ${que}`, String(e?.message || e).slice(0, 200)),
    });
    if (Object.keys(nuevo).length) await ref.set(nuevo, { merge: true });
    logger.info('publicidad lista', { clima: !!nuevo.clima, noticias: nuevo.noticias?.items.length || 0 });
  },
);
