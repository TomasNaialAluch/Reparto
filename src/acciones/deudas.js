// Deudas a mano: personas (`deudaPersonas`) y sus movimientos (`deudaMovimientos`).
// suma → aumenta el saldo (nos deben más / les pagamos); resta → lo reduce (nos pagaron / les debemos más).
import { addDoc, collection, deleteDoc, doc, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../firebase/config';

const PERSONAS = 'deudaPersonas';
const MOVIMIENTOS = 'deudaMovimientos';

export const agregarPersona = async (nombre) => {
  const limpio = String(nombre || '').trim();
  if (!limpio) throw new Error('Falta el nombre');
  return (await addDoc(collection(db, PERSONAS), { nombre: limpio, createdAt: serverTimestamp() })).id;
};

/** Borra la persona y TODOS sus movimientos. No se puede deshacer. */
export const eliminarPersona = async (personaId) => {
  const snap = await getDocs(query(collection(db, MOVIMIENTOS), where('personaId', '==', personaId)));
  await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, MOVIMIENTOS, d.id))));
  await deleteDoc(doc(db, PERSONAS, personaId));
};

export const agregarMovimiento = async ({ personaId, tipo, monto, fecha, descripcion = '' }) =>
  (await addDoc(collection(db, MOVIMIENTOS), { personaId, tipo, monto, fecha, descripcion, createdAt: serverTimestamp() })).id;

export const eliminarMovimiento = (id) => deleteDoc(doc(db, MOVIMIENTOS, id));
