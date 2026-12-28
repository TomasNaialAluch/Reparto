// Catálogo de etiquetas de contactos creadas desde el árbol aunque todavía no tengan ningún contacto (`pedidos_config/etiquetas_contactos`).
import { useCallback, useEffect, useState } from 'react';
import { arrayUnion, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

const REF = () => doc(db, 'pedidos_config', 'etiquetas_contactos');

export const useEtiquetasContactos = () => {
  const [lista, setLista] = useState([]);
  useEffect(() => onSnapshot(REF(), (s) => setLista(s.data()?.lista || []), (e) => console.error('Etiquetas de contactos:', e)), []);
  const crear = useCallback((nombre) => setDoc(REF(), { lista: arrayUnion(nombre), updatedAt: serverTimestamp() }, { merge: true }), []);
  return { lista, crear };
};
