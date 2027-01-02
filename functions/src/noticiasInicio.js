// Deja los titulares del Inicio en `pantalla_publicidad/inicio` una vez por hora. Hace falta el servidor porque los diarios
// no permiten que el navegador lea sus titulares. La página solo lee ese documento. Un tema que falla no pisa lo anterior.
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions/v2';
import { getFirestore } from 'firebase-admin/firestore';
import { REGION } from './config.js';
import { armarNoticiasInicio } from './noticiasInicioDatos.js';

export const noticiasInicio = onSchedule(
  { schedule: '10 4-22 * * *', timeZone: 'America/Argentina/Buenos_Aires', region: REGION, timeoutSeconds: 60, memory: '256MiB', maxInstances: 1 },
  async () => {
    const nuevo = await armarNoticiasInicio({
      ahora: Date.now(), avisar: (que, e) => logger.warn(`noticias del inicio: ${que}`, String(e?.message || e).slice(0, 200)),
    });
    if (nuevo) await getFirestore().doc('pantalla_publicidad/inicio').set(nuevo, { merge: true });
  },
);
