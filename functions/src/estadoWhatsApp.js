// "¿Está conectado el WhatsApp del bot?": se lo pregunta a Meta, no se adivina por el último mensaje.
// La página lo pide con `estadoWhatsApp` (misma región que el asistente, la que usa la página por defecto); la respuesta se guarda 5 minutos para no consultar a Meta en cada visita.
// Los registros del servidor no llevan teléfonos.
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onCall } from 'firebase-functions/v2/https';
import { db } from './datos.js';
import { exigirPermiso } from './equipo.js';
import { VERSION_GRAPH } from './whatsappMeta.js';

const WHATSAPP_TOKEN = defineSecret('WHATSAPP_TOKEN');
export const VIGENCIA_MS = 5 * 60_000;
const CAMPOS = 'status,quality_rating,messaging_limit_tier,verified_name,display_phone_number,name_status';

/** Lo que dice Meta del número del bot. Tira error si Meta no contesta (sin datos del número). */
export const consultarMeta = async ({ token, numeroId, pedir = fetch }) => {
  const r = await pedir(`https://graph.facebook.com/${VERSION_GRAPH}/${encodeURIComponent(numeroId)}?fields=${CAMPOS}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(`Meta no dio el estado (${r.status}, código ${cuerpo?.error?.code ?? 'sin dato'})`);
    e.codigoMeta = cuerpo?.error?.code ?? null;
    throw e;
  }
  return cuerpo;
};

const CALIDAD = { GREEN: 'alta', YELLOW: 'media', RED: 'baja' };
const MOTIVOS = {
  DISCONNECTED: 'Meta dice que el número está desconectado.',
  FLAGGED: 'Meta marcó el número por la calidad de los mensajes.',
  RESTRICTED: 'Meta restringió el número: no puede mandar mensajes nuevos.',
  BANNED: 'Meta bloqueó el número.',
  PENDING: 'El número todavía está pendiente de activación en Meta.',
  UNVERIFIED: 'El número todavía no está verificado en Meta.',
};

/**
 * Pasa la respuesta de Meta a lo que muestra la página.
 * { nivel: 'ok' | 'aviso' | 'error' | 'desconocido', titulo, detalle, calidad, nombre, ultimoMensaje, verificado }
 */
export const resumirEstado = ({ meta, error, ultimoMensaje = null, ahora = new Date() }) => {
  const base = { ultimoMensaje, verificado: ahora.toISOString() };
  if (error) {
    return {
      ...base, nivel: 'desconocido', titulo: 'No se pudo verificar',
      detalle: error === 'sinNumero' ? 'El bot todavía no recibió ningún mensaje, así que no sabe qué número consultar.' : 'Meta no contestó. Se vuelve a probar en unos minutos.',
      calidad: null, nombre: null,
    };
  }
  const estado = String(meta?.status || '').toUpperCase();
  const calidad = CALIDAD[String(meta?.quality_rating || '').toUpperCase()] || null;
  const nombre = meta?.verified_name || null;
  if (estado === 'CONNECTED') {
    const viejo = ultimoMensaje && ahora - new Date(ultimoMensaje) > 24 * 3600_000;
    if (calidad === 'baja') {
      return { ...base, nivel: 'aviso', titulo: 'Conectado, calidad baja', detalle: 'Meta puede limitar los envíos si la calidad no mejora.', calidad, nombre };
    }
    return {
      ...base, nivel: viejo ? 'aviso' : 'ok', titulo: viejo ? 'Conectado, sin mensajes hoy' : 'Conectado',
      detalle: viejo ? 'Meta lo ve activo, pero no entra ningún mensaje desde hace más de un día.' : 'Meta confirma que el número del bot está activo.',
      calidad, nombre,
    };
  }
  return {
    ...base, nivel: 'error', titulo: 'Desconectado o con problema',
    detalle: MOTIVOS[estado] || `Meta informa el estado "${estado || 'sin dato'}".`, calidad, nombre,
  };
};

/** El último mensaje que escribió un cliente por WhatsApp (ISO) o null. */
const ultimoEntrante = async () => {
  const snap = await db.collection('pedidos_conversaciones').orderBy('ultimoEntrante', 'desc').limit(1).get();
  return snap.docs[0]?.data()?.ultimoEntrante || null;
};

export const estadoWhatsApp = onCall(
  { timeoutSeconds: 30, maxInstances: 3, secrets: [WHATSAPP_TOKEN] },
  async (request) => {
    await exigirPermiso(request, 'kilos'); // los mismos que ven la pantalla Pedidos (src/utils/permisosRutas.js)
    const ref = db.collection('pedidos_config').doc('whatsapp_estado');
    const guardado = (await ref.get()).data();
    const forzar = request.data?.actualizar === true;
    if (!forzar && guardado?.verificado && Date.now() - new Date(guardado.verificado).getTime() < VIGENCIA_MS) return guardado;

    const [numeroId, ultimoMensaje] = await Promise.all([
      db.collection('pedidos_config').doc('whatsapp').get().then((d) => d.data()?.numeroId || null),
      ultimoEntrante().catch(() => null),
    ]);
    let estado;
    if (!numeroId) {
      estado = resumirEstado({ error: 'sinNumero', ultimoMensaje });
    } else {
      try {
        const meta = await consultarMeta({ token: WHATSAPP_TOKEN.value().trim(), numeroId });
        estado = resumirEstado({ meta, ultimoMensaje });
      } catch (error) {
        logger.warn('estadoWhatsApp: Meta no contestó', { mensaje: error?.message });
        estado = resumirEstado({ error: 'meta', ultimoMensaje });
      }
    }
    await ref.set(estado);
    return estado;
  }
);
