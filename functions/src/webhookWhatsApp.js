// La puerta de entrada de WhatsApp: Meta avisa acá cada mensaje.
// Necesita tres secretos que carga el dueño en Firebase (nunca en el código):
//   firebase functions:secrets:set META_APP_SECRET
//   firebase functions:secrets:set WEBHOOK_VERIFY_TOKEN
//   firebase functions:secrets:set WHATSAPP_TOKEN
// Los registros del servidor no llevan teléfonos ni textos de clientes.
import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { logger } from 'firebase-functions';
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { atenderEco } from './atencionWhatsApp.js';
import { REGION } from './config.js';
import { cargarCatalogo } from './datos.js';
import { llm } from './llmBot.js';
import * as repo from './repoWhatsApp.js';
import { atenderTanda } from './tandaWhatsApp.js';
import { desafioValido, descargarMedia, enviarLista, enviarTexto, firmaValida, leerAviso } from './whatsappMeta.js';

const META_APP_SECRET = defineSecret('META_APP_SECRET');
const WEBHOOK_VERIFY_TOKEN = defineSecret('WEBHOOK_VERIFY_TOKEN');
const WHATSAPP_TOKEN = defineSecret('WHATSAPP_TOKEN');

export const webhookWhatsApp = onRequest(
  {
    region: REGION, memory: '256MiB', timeoutSeconds: 180, maxInstances: 5, invoker: 'public',
    secrets: [META_APP_SECRET, WEBHOOK_VERIFY_TOKEN, WHATSAPP_TOKEN],
  },
  async (req, res) => {
    if (req.method === 'GET') {
      const desafio = desafioValido(req.query, WEBHOOK_VERIFY_TOKEN.value().trim());
      if (desafio === null) res.status(403).send('No');
      else res.status(200).send(desafio);
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).send('No');
      return;
    }
    if (!firmaValida(req.rawBody, req.get('x-hub-signature-256'), META_APP_SECRET.value().trim())) {
      logger.warn('webhookWhatsApp: firma no válida');
      res.status(401).send('No');
      return;
    }

    const { mensajes, ecos } = leerAviso(req.body);
    const deps = {
      ...repo,
      catalogo: cargarCatalogo,
      llm,
      duenio: randomUUID(),
      reloj: Date.now,
      esperar: (ms) => esperar(ms),
      enviar: (m) => enviarTexto({ ...m, token: WHATSAPP_TOKEN.value().trim() }),
      enviarLista: (m) => enviarLista({ ...m, token: WHATSAPP_TOKEN.value().trim() }),
      guardarComprobante: (m) => repo.guardarComprobante({
        ...m, bajar: (id) => descargarMedia({ token: WHATSAPP_TOKEN.value().trim(), id }),
      }),
    };
    let fallo = false;
    for (const eco of ecos) {
      try {
        await atenderEco(eco, deps);
      } catch (error) {
        fallo = true;
        logger.error('webhookWhatsApp: no se pudo anotar un eco', { mensaje: error?.message });
      }
    }
    // Los mensajes seguidos de un mismo cliente se juntan y se contestan de una vez.
    const telefonos = [...new Set(mensajes.map((m) => m.de))];
    await Promise.all(telefonos.map(async (telefono) => {
      try {
        const suyos = mensajes.filter((m) => m.de === telefono);
        const resultado = await atenderTanda(telefono, suyos, deps);
        if (resultado === 'enCurso') fallo = true;
        logger.info('webhookWhatsApp: mensajes', { resultado, cantidad: suyos.length });
      } catch (error) {
        fallo = true;
        logger.error('webhookWhatsApp: no se pudo atender', { mensaje: error?.message });
      }
    }));
    // Con 500 Meta repite el aviso; lo que ya se guardó no se vuelve a anotar.
    res.status(fallo ? 500 : 200).send(fallo ? 'Reintentar' : 'OK');
  }
);
