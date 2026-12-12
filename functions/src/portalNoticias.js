// Función aparte para el portal de Noticias: los diarios no dejan que el navegador lea su RSS (CORS).
// Solo lee fuentes públicas; no toca la base ni nada del bot.
import { logger } from 'firebase-functions';
import { onRequest } from 'firebase-functions/v2/https';
import { REGION } from './config.js';
import { armarPortal } from './portalFuentes.js';

const DURA = 5 * 60 * 1000;
let guardado = null; // { en, datos }: evita pedirle a los diarios en cada visita

export const portalNoticias = onRequest(
  { region: REGION, memory: '256MiB', timeoutSeconds: 30, maxInstances: 2, invoker: 'public', cors: true },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Usá GET.' });
      return;
    }
    try {
      if (!guardado || Date.now() - guardado.en > DURA) {
        const datos = await armarPortal();
        // Si falló algo entero no se guarda, así el próximo pedido reintenta.
        if (!datos.noticias || !datos.boca) {
          res.set('Cache-Control', 'no-store').json(datos);
          return;
        }
        guardado = { en: Date.now(), datos };
      }
      res.set('Cache-Control', 'public, max-age=300').json(guardado.datos);
    } catch (error) {
      logger.error('portalNoticias', error);
      res.status(502).json({ error: 'No se pudo armar el portal.' });
    }
  },
);
