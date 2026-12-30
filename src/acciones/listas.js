// Lista de precios: proveedores (`proveedores`), paquetes (`pronelis`) y sus listas (`listasPrecios`).
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

const ahora = () => new Date().toISOString();
const deProveedor = (nombre, contacto) => ({ nombre: nombre.trim(), contacto: contacto.trim() });
const dePaquete = (nombre, productos) => ({ nombre: nombre.trim(), productos: productos.map((p) => ({ nombre: p.nombre.trim() })) });

export const crearProveedor = async (nombre, contacto) =>
  (await addDoc(collection(db, 'proveedores'), { ...deProveedor(nombre, contacto), fechaCreacion: ahora() })).id;
export const actualizarProveedor = (id, nombre, contacto) => updateDoc(doc(db, 'proveedores', id), deProveedor(nombre, contacto));
export const eliminarProveedor = (id) => deleteDoc(doc(db, 'proveedores', id));

export const crearPronelis = async (nombre, productos) =>
  (await addDoc(collection(db, 'pronelis'), { ...dePaquete(nombre, productos), fechaCreacion: ahora() })).id;
export const actualizarPronelis = (id, nombre, productos) => updateDoc(doc(db, 'pronelis', id), dePaquete(nombre, productos));
export const eliminarPronelis = (id) => deleteDoc(doc(db, 'pronelis', id));

export const crearLista = async (datos) =>
  (await addDoc(collection(db, 'listasPrecios'), { ...datos, fechaCreacion: datos.fechaCreacion || ahora() })).id;
export const actualizarLista = (id, datos) => updateDoc(doc(db, 'listasPrecios', id), { ...datos, fechaModificacion: ahora() });
export const eliminarLista = (id) => deleteDoc(doc(db, 'listasPrecios', id));
