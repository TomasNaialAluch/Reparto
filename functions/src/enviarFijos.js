// Cada 5 minutos: si es el día y la hora de algún reparto, escribe a los clientes fijos.
// Los registros del servidor no llevan teléfonos ni nombres.
import { FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { ZONA } from './cerebro.js';
import { REGION } from './config.js';
import { db } from './datos.js';
import { enviarPendientes } from './envioFijos.js';
import { contactos } from './repoWhatsApp.js';
import { enviarPlantilla } from './whatsappMeta.js';

const WHATSAPP_TOKEN = defineSecret('WHATSAPP_TOKEN');
const YA_EXISTE = 6; // código de Firestore

const dato = async (id) => (await db.collection('pedidos_config').doc(id).get()).data();
const envio = (id) => db.collection('pedidos_fijos_envios').doc(id);

export const enviarClientesFijos = onSchedule(
  { region: REGION, schedule: 'every 5 minutes', timeZone: ZONA, maxInstances: 1, timeoutSeconds: 240, secrets: [WHATSAPP_TOKEN] },
  async () => {
    const cuenta = await enviarPendientes({
      config: () => dato('clientes_fijos'),
      numeroId: async () => (await dato('whatsapp'))?.numeroId,
      // Los clientes fijos son las fichas que tienen `fijo`; los archivados no llegan acá.
      miembros: async () => (await contactos()).filter((c) => c.fijo).map((c) => ({ id: c.id, ...c.fijo })),
      contactos,
      reservar: async (id, datos) => {
        try {
          await envio(id).create({ ...datos, estado: 'enviando', createdAt: FieldValue.serverTimestamp() });
          return true;
        } catch (error) {
          if (error?.code === YA_EXISTE) return false;
          throw error;
        }
      },
      enviar: (m) => enviarPlantilla({ ...m, token: WHATSAPP_TOKEN.value().trim() }),
      resultado: async (id, estado, telefono) => {
        await envio(id).update({ estado, updatedAt: FieldValue.serverTimestamp() });
        if (estado !== 'enviado') return;
        // Charla nueva: lo que conteste se lee desde cero, salvo que haya una persona atendiendo.
        const charla = db.collection('pedidos_conversaciones').doc(telefono);
        if ((await charla.get()).data()?.estado !== 'humano') {
          await charla.set({ canal: 'whatsapp', estado: 'menu', pendiente: null }, { merge: true });
        }
      },
    });
    if (cuenta.enviados || cuenta.fallidos) logger.info('clientes fijos: envío', cuenta);
  }
);
