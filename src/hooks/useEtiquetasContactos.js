// Catálogo de etiquetas de contactos creadas desde el árbol aunque todavía no tengan ningún contacto (`pedidos_config/etiquetas_contactos`).
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { crearEtiqueta } from '../acciones/contactos';

const REF = () => doc(db, 'pedidos_config', 'etiquetas_contactos');

export const useEtiquetasContactos = () => {
  const [lista, setLista] = useState([]);
  useEffect(() => onSnapshot(REF(), (s) => setLista(s.data()?.lista || []), (e) => console.error('Etiquetas de contactos:', e)), []);
  return { lista, crear: crearEtiqueta };
};
