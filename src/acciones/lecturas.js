// Lecturas puntuales de la base, para las acciones que necesitan ver cómo está todo ahora.
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';

const aObjeto = (d) => ({ id: d.id, ...d.data() });

export const leerUno = async (coleccion, id) => {
  if (!id) return null;
  const s = await getDoc(doc(db, coleccion, id));
  return s.exists() ? aObjeto(s) : null;
};
export const leerTodos = async (coleccion) => (await getDocs(collection(db, coleccion))).docs.map(aObjeto);
export const leerDonde = async (coleccion, campo, valor) =>
  (await getDocs(query(collection(db, coleccion), where(campo, '==', valor)))).docs.map(aObjeto);
