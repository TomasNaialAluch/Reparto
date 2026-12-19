// La base de datos para el webhook de WhatsApp.
import { FieldValue } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { ultimosPedidosDe } from './clientes.js';
import { ultimoPedidoDe } from './compartido/pedidosBot.js';
import { db } from './datos.js';

const MAX_POR_VENTANA = 30; // mensajes de un mismo número cada 10 minutos
const YA_EXISTE = 6; // código de Firestore

const refConversacion = (telefono) => db.collection('pedidos_conversaciones').doc(telefono);
const refRecibido = (id) => db.collection('pedidos_recibidos').doc(Buffer.from(id).toString('base64url'));

export const yaProcesado = async (id) => (await refRecibido(id).get()).exists;

export const excedeLimite = async (telefono) => {
  const ventana = Math.floor(Date.now() / 600_000);
  const ref = db.collection('pedidos_limites').doc(`wa_${telefono}_${ventana}`);
  return db.runTransaction(async (tx) => {
    const n = ((await tx.get(ref)).data()?.n || 0) + 1;
    if (n > MAX_POR_VENTANA) return true;
    tx.set(ref, { n, updatedAt: FieldValue.serverTimestamp() });
    return false;
  });
};

export const leerConversacion = async (telefono) => (await refConversacion(telefono).get()).data() || {};

export const contactos = async () => (await db.collection('contactos').get()).docs
  .map((d) => ({ id: d.id, ...d.data() }))
  .filter((c) => c.activo !== false && c.roles?.cliente);

export const datosCliente = async (clienteId) => {
  // Los datos de "cliente fijo" viven dentro de la ficha del cliente (`contactos/{id}.fijo`).
  const [ficha, pedidos] = await Promise.all([
    db.collection('contactos').doc(clienteId).get(),
    db.collection('pedidos').where('clienteId', '==', clienteId).get(),
  ]);
  return {
    programacion: ficha.data()?.fijo ? { id: clienteId, ...ficha.data().fijo } : undefined,
    ultimoPedido: ultimoPedidoDe(pedidos.docs.map((d) => d.data()), clienteId),
    ultimosPedidos: ultimosPedidosDe(pedidos.docs.map((d) => d.data()), clienteId),
  };
};

/** El pedido pendiente del bot para ese cliente y día: se le suman los renglones. A lo anotado a mano no. */
const pedidoAbierto = async ({ clienteId, fecha, telefono }) => (await db.collection('pedidos').where('clienteId', '==', clienteId).get())
  .docs.find((d) => d.data().fecha === fecha && d.data().estado === 'pendiente' && !d.data().etiqueta && d.data().origen !== 'manual'
    // Si el cliente tiene dos números y escriben los dos, cada pedido es aparte: así se ve si está duplicado.
    && (!d.data().telefono || !telefono || d.data().telefono === telefono));

/**
 * Guarda todo junto, incluida la marca de "ya recibido": si Meta repite el aviso, no se anota dos veces.
 * Devuelve false si el mensaje ya estaba.
 */
export const guardar = async ({ mensajeId, telefono, conversacion, pedido, pago, bandeja, baja, parcial, respuestaFijos, numeroId }) => {
  const abierto = pedido?.sumar ? await pedidoAbierto(pedido) : null;
  // Una charla suelta solo entra al tablero si a ese cliente ya se le escribió por ese reparto.
  const idFijos = respuestaFijos && `${respuestaFijos.fechaReparto}_${respuestaFijos.clienteId}`;
  const anotarFijos = !!respuestaFijos
    && (respuestaFijos.tipo !== 'otro' || (await db.collection('pedidos_fijos_envios').doc(idFijos).get()).exists);
  const lote = db.batch();
  const ahora = FieldValue.serverTimestamp();
  lote.create(refRecibido(mensajeId), { en: ahora });
  lote.set(refConversacion(telefono), { ...conversacion, updatedAt: ahora }, { merge: !!parcial });

  if (pedido) {
    const ref = abierto?.ref || db.collection('pedidos').doc();
    const base = Date.now().toString(36);
    const renglones = pedido.renglones.map((texto, i) => ({ id: `lin_${ref.id}_${base}_${i}`, texto, hecha: false }));
    if (abierto) {
      lote.update(ref, { renglones: FieldValue.arrayUnion(...renglones), novedadBot: ahora, updatedAt: ahora });
    } else {
      lote.set(ref, {
        fecha: pedido.fecha,
        cliente: pedido.cliente,
        clienteId: pedido.clienteId,
        ...(pedido.telefono ? { telefono: pedido.telefono } : {}),
        renglones,
        estado: 'pendiente',
        origen: 'whatsapp',
        ...(pedido.etiqueta ? { etiqueta: pedido.etiqueta } : {}),
        notas: pedido.notas,
        novedadBot: ahora,
        creada: new Date().toISOString(),
        createdAt: ahora,
        updatedAt: ahora,
      });
    }
  }
  if (pago) {
    // Un pago informado entra "por confirmar": un administrador lo compara con el banco. No toca ningún saldo.
    // El id sale del mensaje: si Meta repite el aviso, no se duplica.
    const previos = (await db.collection('pagos_recibidos').where('clienteId', '==', pago.clienteId).get()).docs.map((d) => d.data());
    lote.set(db.collection('pagos_recibidos').doc(Buffer.from(mensajeId).toString('base64url')), {
      ...pago,
      estado: 'por_confirmar',
      origen: 'whatsapp',
      posibleDuplicado: previos.some((p) => p.monto === pago.monto && p.fecha === pago.fecha && p.estado !== 'rechazado'),
      creada: new Date().toISOString(),
      createdAt: ahora,
    });
  }
  if (bandeja) {
    lote.set(db.collection('pedidos_mensajes').doc(), {
      ...bandeja, direccion: 'entrante', estado: 'nuevo', origen: 'whatsapp', pedidoId: null,
      creada: new Date().toISOString(), createdAt: ahora,
    });
  }
  if (baja) {
    // Pidió no recibir más: queda marcado en su ficha y no se le vuelve a escribir.
    lote.set(db.collection('contactos').doc(baja), { fijo: { activo: false, baja: true }, updatedAt: ahora }, { merge: true });
  }

  if (anotarFijos) {
    const { texto, tipo, ...datos } = respuestaFijos;
    lote.set(db.collection('pedidos_fijos_respuestas').doc(idFijos), {
      ...datos,
      textos: FieldValue.arrayUnion({ texto, en: new Date().toISOString() }),
      ...(tipo === 'otro' ? {} : { [tipo]: true }),
      updatedAt: ahora,
    }, { merge: true });
  }
  // El envío programado necesita saber desde qué número escribir: el mismo por el que llegan.
  if (numeroId) lote.set(db.collection('pedidos_config').doc('whatsapp'), { numeroId }, { merge: true });

  try {
    await lote.commit();
    return true;
  } catch (error) {
    if (error?.code === YA_EXISTE) return false;
    throw error;
  }
};

const EXTENSIONES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

/**
 * Baja el comprobante de Meta y lo guarda en Storage (carpeta comprobantes/, solo lo leen los administradores
 * logueados: ver storage.rules). Devuelve lo que se anota en el pago. `bajar` baja el archivo de Meta.
 */
export const guardarComprobante = async ({ archivo, clienteId, mensajeId, bajar }) => {
  const { datos, mime } = await bajar(archivo.id);
  const tipo = String(mime || archivo.mime).split(';')[0].toLowerCase();
  const extension = EXTENSIONES[tipo];
  if (!extension) throw new Error('Tipo de comprobante no permitido');
  const ruta = `comprobantes/${clienteId}/${Buffer.from(mensajeId).toString('base64url')}.${extension}`;
  await getStorage().bucket().file(ruta).save(datos, { contentType: tipo, resumable: false });
  return { ruta, mime: tipo, bytes: datos.length };
};
