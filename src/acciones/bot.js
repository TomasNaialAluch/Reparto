// Lo que el bot de WhatsApp lee para contestar: precios, promociones, preguntas frecuentes y sus ajustes.
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { getLocalDateString } from '../utils/date';

/** Firestore no acepta `undefined`: se descartan esos campos. */
const sinUndefined = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

/** Crea (sin id) o actualiza (con id) un documento. Devuelve el id. */
const guardar = async (coleccion, datos, id = null) => {
  const base = sinUndefined({ ...datos, updatedAt: serverTimestamp() });
  if (id) {
    await setDoc(doc(db, coleccion, id), base, { merge: true });
    return id;
  }
  return (await addDoc(collection(db, coleccion), { ...base, createdAt: serverTimestamp() })).id;
};
const activar = (coleccion) => (id, activa) => updateDoc(doc(db, coleccion, id), { activa, updatedAt: serverTimestamp() });
const quitar = (coleccion) => (id) => deleteDoc(doc(db, coleccion, id));

export const guardarPrecio = (corteId, { corte, precioKg, disponible = true }) =>
  guardar('pedidos_precios', { corte, precioKg: Number(precioKg), disponible, actualizado: getLocalDateString() }, corteId);
/**
 * Saca un corte de la lista de precios (o lo vuelve a poner). El corte no se borra de ningún lado:
 * solo queda marcado acá, y apagado para que el bot no mande su precio.
 */
export const ocultarCorte = (corteId, corte, oculto) => guardar('pedidos_precios', { corte, oculto, disponible: !oculto }, corteId);
export const quitarPrecio = quitar('pedidos_precios');

export const guardarPromocion = ({ titulo, descripcion = '', desde = '', hasta = '', activa = true }, id = null) =>
  guardar('pedidos_promociones', { titulo: String(titulo || '').trim(), descripcion: String(descripcion).trim(), desde, hasta, activa }, id);
export const activarPromocion = activar('pedidos_promociones');
export const quitarPromocion = quitar('pedidos_promociones');

export const guardarFaq = ({ tema, respuesta, activa = true }, id = null) =>
  guardar('pedidos_faq', { tema: String(tema || '').trim(), respuesta: String(respuesta || '').trim(), activa }, id);
export const activarFaq = activar('pedidos_faq');
export const quitarFaq = quitar('pedidos_faq');

/** Avance del trámite de conexión con WhatsApp. */
export const guardarConexion = (cambios) => setDoc(doc(db, 'pedidos_config', 'whatsapp'), { ...cambios, updatedAt: serverTimestamp() }, { merge: true });
/** Cuándo el bot manda a la gente a la página de La Trinidad: { enlaceChat, recomendarCuenta }, y desde cuántos kilos
 *  se arma un presupuesto: { minimoPresupuestoKg }. */
export const guardarPagina = (cambios) => setDoc(doc(db, 'pedidos_config', 'bot'), { ...cambios, updatedAt: serverTimestamp() }, { merge: true });
/** Mensaje automático a los clientes fijos: prendido o apagado, días, horas y texto. */
export const guardarEnvioFijos = (cambios) => setDoc(doc(db, 'pedidos_config', 'clientes_fijos'), { ...cambios, updatedAt: serverTimestamp() }, { merge: true });
