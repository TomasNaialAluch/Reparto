// Agenda del día (`agenda`): un documento por tarea.
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { horaEn } from '../utils/agenda';

const COLECCION = 'agenda';

export const agregarTarea = async (fecha, { texto, hora = null, alarma = null }) => {
  const limpio = String(texto || '').trim();
  if (!limpio) return null;
  const ref = await addDoc(collection(db, COLECCION), {
    fecha,
    hora: hora || null,
    texto: limpio,
    hecha: false,
    // Con hora, la alarma viene prendida por defecto
    alarma: alarma === null ? !!hora : !!alarma,
    avisadaAt: null,
    contactoId: null,
    creada: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

const actualizar = async (id, cambios) => {
  await updateDoc(doc(db, COLECCION, id), { ...cambios, updatedAt: serverTimestamp() });
};

export const alternarHecha = (id, hecha) => actualizar(id, { hecha });
export const alternarAlarma = (id, alarma) => actualizar(id, { alarma, avisadaAt: null });
export const marcarAvisada = (id) => actualizar(id, { avisadaAt: new Date().toISOString() });
export const posponer = (id, minutos = 10) => actualizar(id, { hora: horaEn(minutos), alarma: true, avisadaAt: null });
export const moverAFecha = (id, nuevaFecha) => actualizar(id, { fecha: nuevaFecha });
export const eliminarTarea = async (id) => { await deleteDoc(doc(db, COLECCION, id)); };
