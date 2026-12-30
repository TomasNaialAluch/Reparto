// Lo propio de la API de WhatsApp de Meta: verificar el webhook, validar la firma, leer los avisos y
// mandar texto. No toca Firebase, así se prueba solo.
// Las formas de los datos están escritas según la documentación de la Cloud API que conocemos:
// se confirman con los avisos de prueba de Meta antes de usarlo con clientes.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const VERSION_GRAPH = 'v23.0';
const MAX_TEXTO = 4096;

const iguales = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Paso de verificación (GET): devuelve el desafío a contestar, o null si el token no coincide. */
export const desafioValido = (query = {}, tokenEsperado = '') => (
  tokenEsperado && query['hub.mode'] === 'subscribe' && iguales(query['hub.verify_token'] ?? '', tokenEsperado)
    ? String(query['hub.challenge'] ?? '')
    : null
);

/** ¿El aviso lo mandó Meta? La cabecera es "sha256=<hmac del cuerpo tal cual llegó>". */
export const firmaValida = (cuerpoCrudo, cabecera, secreto) => {
  if (!cuerpoCrudo || !secreto || !String(cabecera || '').startsWith('sha256=')) return false;
  const esperada = `sha256=${createHmac('sha256', secreto).update(cuerpoCrudo).digest('hex')}`;
  return iguales(cabecera, esperada);
};

/** Un mensaje de Meta → lo que entiende el bot: texto, o `media` si no se puede leer. */
const leerMensaje = (m) => {
  if (m.type === 'text') return { texto: m.text?.body || '', media: null };
  if (m.type === 'interactive') {
    const elegido = m.interactive?.list_reply || m.interactive?.button_reply;
    return { texto: elegido?.id || elegido?.title || '', media: null, elegido: true };
  }
  if (m.type === 'button') return { texto: m.button?.text || '', media: null };
  if (m.type === 'audio') return { texto: '', media: 'audio' };
  // Fotos y archivos: se guarda cuál es para poder bajarlo si es un comprobante de pago.
  if (m.type === 'image' || m.type === 'document') {
    const a = m[m.type] || {};
    return {
      texto: '', media: 'imagen',
      archivo: a.id ? { id: a.id, mime: a.mime_type || '', nombre: a.filename || '' } : null,
    };
  }
  // Reacciones y avisos del sistema no son un mensaje para contestar.
  if (m.type === 'reaction' || m.type === 'system') return null;
  return { texto: '', media: 'imagen' };
};

/** El único número donde atiende el bot: +54 9 11 7350-8899. Cualquier otro de la cuenta se ignora. */
export const NUMERO_DEL_BOT = '73508899';
const esDelBot = (numero) => String(numero || '').replace(/\D/g, '').endsWith(NUMERO_DEL_BOT);

/**
 * { mensajes, ecos } de un aviso. `ecos` son los mensajes que una persona mandó desde la app del
 * celular: sirven para que el bot se calle en ese chat. Los cambios de estado (entregado, leído) se ignoran.
 */
export const leerAviso = (cuerpo) => {
  const salida = { mensajes: [], ecos: [] };
  if (cuerpo?.object !== 'whatsapp_business_account') return salida;
  const cambios = (cuerpo.entry || []).flatMap((e) => e?.changes || []);
  cambios.forEach(({ value } = {}) => {
    const numeroId = value?.metadata?.phone_number_id;
    if (!numeroId || !esDelBot(value.metadata.display_phone_number)) return;
    const nombres = Object.fromEntries((value.contacts || []).map((c) => [c.wa_id, c.profile?.name || '']));
    (value.messages || []).forEach((m) => {
      const leido = m?.id && m.from ? leerMensaje(m) : null;
      if (leido) salida.mensajes.push({ id: m.id, de: m.from, nombre: nombres[m.from] || '', numeroId, hora: Number(m.timestamp) || 0, ...leido });
    });
    (value.message_echoes || []).forEach((m) => {
      if (m?.id && m.to) salida.ecos.push({ id: m.id, para: m.to, numeroId });
    });
  });
  return salida;
};

/** Manda un texto. Tira error si Meta lo rechaza (sin incluir el teléfono ni el texto). */
export const enviarTexto = async ({ token, numeroId, para, texto, pedir = fetch }) => {
  const r = await pedir(`https://graph.facebook.com/${VERSION_GRAPH}/${numeroId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: para, type: 'text', text: { body: String(texto).slice(0, MAX_TEXTO) },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    const detalle = await r.json().catch(() => ({}));
    throw new Error(`Meta rechazó el envío (${r.status}, código ${detalle?.error?.code ?? 'sin dato'})`);
  }
};

/** Manda una plantilla aprobada (lo único que deja Meta si el cliente no escribió en las últimas 24 h). */
export const enviarPlantilla = async ({ token, numeroId, para, nombre, idioma, variables = [], pedir = fetch }) => {
  const r = await pedir(`https://graph.facebook.com/${VERSION_GRAPH}/${numeroId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: para,
      type: 'template',
      template: {
        name: nombre,
        language: { code: idioma },
        components: [{ type: 'body', parameters: variables.map((v) => ({ type: 'text', text: String(v) })) }],
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    const detalle = await r.json().catch(() => ({}));
    throw new Error(`Meta rechazó el envío (${r.status}, código ${detalle?.error?.code ?? 'sin dato'})`);
  }
};

const MAX_FILA_TITULO = 24;
const MAX_FILA_DETALLE = 72;

/**
 * Manda una lista desplegable (máximo 10 opciones). `filas`: [{ id, title, description? }].
 * Al elegir una opción, Meta avisa con el `id` de esa fila.
 */
export const enviarLista = async ({ token, numeroId, para, cuerpo, boton = 'Ver opciones', filas, pedir = fetch }) => {
  const r = await pedir(`https://graph.facebook.com/${VERSION_GRAPH}/${numeroId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: para,
      type: 'interactive',
      interactive: {
        type: 'list',
        body: { text: String(cuerpo).slice(0, 1024) },
        action: {
          button: String(boton).slice(0, 20),
          sections: [{
            title: 'Opciones',
            rows: filas.slice(0, 10).map((f) => ({
              id: String(f.id),
              title: String(f.title).slice(0, MAX_FILA_TITULO),
              ...(f.description ? { description: String(f.description).slice(0, MAX_FILA_DETALLE) } : {}),
            })),
          }],
        },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    const detalle = await r.json().catch(() => ({}));
    throw new Error(`Meta rechazó el envío (${r.status}, código ${detalle?.error?.code ?? 'sin dato'})`);
  }
};

const errorDeMeta = async (r) => {
  const detalle = await r.json().catch(() => ({}));
  const e = new Error(`Meta rechazó el envío (${r.status}, código ${detalle?.error?.code ?? 'sin dato'})`);
  e.codigoMeta = detalle?.error?.code ?? null;
  return e;
};

/** Sube una imagen a Meta y devuelve su id, para mandarla en un mensaje. */
export const subirImagen = async ({ token, numeroId, datos, mime = 'image/png', pedir = fetch }) => {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mime);
  form.append('file', new Blob([datos], { type: mime }), 'comprobante.png');
  const r = await pedir(`https://graph.facebook.com/${VERSION_GRAPH}/${numeroId}/media`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) throw await errorDeMeta(r);
  const cuerpo = await r.json().catch(() => ({}));
  if (!cuerpo?.id) throw new Error('Meta no dio el id de la imagen');
  return cuerpo.id;
};

/** Manda una imagen ya subida. Solo vale dentro de las 24 h del último mensaje del cliente. */
export const enviarImagen = async ({ token, numeroId, para, mediaId, texto = '', pedir = fetch }) => {
  const r = await pedir(`https://graph.facebook.com/${VERSION_GRAPH}/${numeroId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to: para, type: 'image',
      image: { id: mediaId, ...(texto ? { caption: String(texto).slice(0, 1024) } : {}) },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw await errorDeMeta(r);
};

export const MAX_ARCHIVO_BYTES = 10 * 1024 * 1024;

/** Baja una foto o archivo que mandó el cliente. Devuelve { datos: Buffer, mime }. No se loguea nada del archivo. */
export const descargarMedia = async ({ token, id, pedir = fetch, maxBytes = MAX_ARCHIVO_BYTES }) => {
  const cabecera = { Authorization: `Bearer ${token}` };
  const r1 = await pedir(`https://graph.facebook.com/${VERSION_GRAPH}/${encodeURIComponent(id)}`, {
    headers: cabecera, signal: AbortSignal.timeout(10_000),
  });
  if (!r1.ok) throw new Error(`Meta no dio el archivo (${r1.status})`);
  const info = await r1.json();
  if (!info?.url) throw new Error('Meta no dio la dirección del archivo');
  // El token solo se manda a servidores de Meta.
  let destino;
  try { destino = new URL(info.url); } catch { destino = null; }
  if (!destino || destino.protocol !== 'https:' || !/(^|\.)(fbsbx\.com|facebook\.com|whatsapp\.net|fbcdn\.net)$/.test(destino.hostname)) {
    throw new Error('La dirección del archivo no es de Meta');
  }
  if (Number(info.file_size) > maxBytes) throw new Error('El archivo es demasiado grande');
  const r2 = await pedir(info.url, { headers: cabecera, signal: AbortSignal.timeout(20_000) });
  if (!r2.ok) throw new Error(`No se pudo bajar el archivo (${r2.status})`);
  const datos = Buffer.from(await r2.arrayBuffer());
  if (datos.length === 0 || datos.length > maxBytes) throw new Error('El archivo está vacío o es demasiado grande');
  return { datos, mime: info.mime_type || r2.headers?.get?.('content-type') || '' };
};
