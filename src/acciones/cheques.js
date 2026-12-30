// Libro de cheques (`libroCheques`).
import {
  addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const COLECCION = 'libroCheques';
export const MAX_CHEQUES_JUNTOS = 2000;

export const ultimoNumeroCheque = async () => {
  const s = await getDocs(query(collection(db, COLECCION), orderBy('numero', 'desc'), limit(1)));
  return s.empty ? 0 : Number(s.docs[0].data().numero) || 0;
};

/** `datos` trae `numero`, el número interno del libro. */
export const agregarCheque = async (datos) =>
  (await addDoc(collection(db, COLECCION), { ...datos, updatedAt: serverTimestamp(), createdAt: serverTimestamp() })).id;
export const editarCheque = (id, datos) => updateDoc(doc(db, COLECCION, id), { ...datos, updatedAt: serverTimestamp() });
export const eliminarCheque = (id) => deleteDoc(doc(db, COLECCION, id));

/** Rango numérico consecutivo; respeta ceros a la izquierda según el primer valor. */
export const numerosConsecutivos = (primero, cantidad) => {
  const t = String(primero || '').trim();
  const cuantos = Math.min(MAX_CHEQUES_JUNTOS, Math.max(1, parseInt(String(cantidad), 10) || 0));
  if (!t) return { items: [], error: 'Ingresá el primer N° de cheque.' };
  if (!/^\d+$/.test(t)) {
    return { items: [], error: 'En modo rango el primer N° debe ser solo dígitos. Para otros formatos usá "Lista".' };
  }
  const inicio = parseInt(t, 10);
  return { items: Array.from({ length: cuantos }, (_, i) => String(inicio + i).padStart(t.length, '0')), error: null };
};

/** Varios cheques con los mismos datos y distinto número. `desde`: primer número interno del libro. */
export const agregarChequesJuntos = async (comunes, numeros, desde) => {
  const porLote = 450;
  for (let i = 0; i < numeros.length; i += porLote) {
    const lote = writeBatch(db);
    numeros.slice(i, i + porLote).forEach((nroCheque, k) => {
      const numero = desde + i + k;
      lote.set(doc(collection(db, COLECCION)), {
        ...comunes, numeroInterno: String(numero), nroCheque, numero, updatedAt: serverTimestamp(), createdAt: serverTimestamp(),
      });
    });
    await lote.commit();
  }
};

/** Cheques leídos de una planilla: entran todos o ninguno (hasta 500). */
export const importarCheques = async (cheques) => {
  const lote = writeBatch(db);
  cheques.forEach((datos) => {
    lote.set(doc(collection(db, COLECCION)), { ...datos, importadoDePlanilla: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  await lote.commit();
};
