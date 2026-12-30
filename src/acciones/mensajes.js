// Mensajes de WhatsApp (`pedidos_mensajes`) y pagos por transferencia que informan los clientes (`pagos_recibidos`).
import { addDoc, collection, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { getLocalDateString } from '../utils/date';

const COLECCION = 'pedidos_mensajes';
const PAGOS = 'pagos_recibidos';

export const registrarMensaje = async ({ clienteId = null, cliente, direccion, texto, estado, origen = 'manual' }) => {
  const ref = await addDoc(collection(db, COLECCION), {
    clienteId,
    cliente: String(cliente || '').trim(),
    fecha: getLocalDateString(),
    direccion,
    texto: String(texto || '').trim(),
    estado,
    origen,
    pedidoId: null,
    creada: new Date().toISOString(),
    createdAt: serverTimestamp(),
  });
  return ref.id;
};

export const marcarProcesado = async (mensajeId, pedidoId) => {
  await updateDoc(doc(db, COLECCION, mensajeId), { estado: 'procesado', pedidoId, updatedAt: serverTimestamp() });
};

export const descartar = async (mensajeId) => {
  await updateDoc(doc(db, COLECCION, mensajeId), { estado: 'descartado', updatedAt: serverTimestamp() });
};

/** Descarta muchas de una vez (de a 400, el límite de un lote de Firestore es 500). */
export const descartarVarios = async (ids) => {
  for (let i = 0; i < ids.length; i += 400) {
    const lote = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => lote.update(doc(db, COLECCION, id), { estado: 'descartado', updatedAt: serverTimestamp() }));
    await lote.commit();
  }
};

/** 'confirmado' | 'rechazado' | 'por_confirmar'. Confirmar un pago NO modifica ningún saldo por ahora. */
export const cambiarEstadoPago = async (id, estado) => {
  const quien = auth.currentUser?.email || auth.currentUser?.displayName || 'administrador';
  await updateDoc(doc(db, PAGOS, id), {
    estado,
    revisadoPor: estado === 'por_confirmar' ? null : quien,
    revisadoEn: estado === 'por_confirmar' ? null : new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
};
