// Manda por WhatsApp la imagen del comprobante de una boleta al cliente.
// Solo un gerente o quien tiene permiso de facturar; la página pide confirmación antes. Los registros no llevan teléfonos.
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db } from './datos.js';
import { exigirPermiso } from './equipo.js';
import { normalizarTelefonoAR } from './compartido/whatsapp.js';
import { MAX_ARCHIVO_BYTES, enviarImagen, subirImagen } from './whatsappMeta.js';

const WHATSAPP_TOKEN = defineSecret('WHATSAPP_TOKEN');
const FUERA_DE_VENTANA = 131047; // Meta: pasaron más de 24 h desde el último mensaje del cliente

/** Valida lo que manda la página y devuelve { para, datos }. Tira HttpsError si algo no sirve. */
export const validarEnvio = ({ telefono, imagen } = {}) => {
  const normal = normalizarTelefonoAR(telefono);
  if (!normal) throw new HttpsError('invalid-argument', 'El teléfono del cliente no sirve para WhatsApp.');
  const base64 = String(imagen || '').replace(/^data:image\/png;base64,/, '');
  if (!base64 || !/^[A-Za-z0-9+/=]+$/.test(base64)) throw new HttpsError('invalid-argument', 'Falta la imagen del comprobante.');
  const datos = Buffer.from(base64, 'base64');
  // Firma de un PNG: evita mandar cualquier otra cosa desde acá.
  if (datos.length < 100 || datos.subarray(0, 4).toString('hex') !== '89504e47') throw new HttpsError('invalid-argument', 'La imagen no es un PNG.');
  if (datos.length > MAX_ARCHIVO_BYTES) throw new HttpsError('invalid-argument', 'La imagen es demasiado grande.');
  return { para: normal.slice(1), datos };
};

export const enviarBoleta = onCall(
  { timeoutSeconds: 60, maxInstances: 3, memory: '512MiB', secrets: [WHATSAPP_TOKEN] },
  async (request) => {
    await exigirPermiso(request, 'facturar', { mensaje: 'Tu usuario no puede mandar comprobantes.' });
    const { para, datos } = validarEnvio(request.data);
    const texto = String(request.data?.texto || '').slice(0, 500);
    const numeroId = (await db.collection('pedidos_config').doc('whatsapp').get()).data()?.numeroId;
    if (!numeroId) throw new HttpsError('failed-precondition', 'El bot todavía no tiene un número de WhatsApp conectado.');
    const token = WHATSAPP_TOKEN.value().trim();
    try {
      const mediaId = await subirImagen({ token, numeroId, datos });
      await enviarImagen({ token, numeroId, para, mediaId, texto });
    } catch (error) {
      logger.warn('enviarBoleta: Meta rechazó el envío', { mensaje: error?.message });
      if (error?.codigoMeta === FUERA_DE_VENTANA) {
        throw new HttpsError('failed-precondition', 'Pasaron más de 24 horas desde el último mensaje del cliente: WhatsApp no deja mandarle la imagen. Descargala y mandala a mano.');
      }
      throw new HttpsError('internal', 'WhatsApp no aceptó el envío. Probá de nuevo en un rato.');
    }
    logger.info('enviarBoleta: enviada');
    return { ok: true };
  }
);
