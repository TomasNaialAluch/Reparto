// Grupos de clientes (`pedidos_grupos`): por zona, varios locales de una misma empresa, carnicerías de un barrio, etc.
// Cada grupo guarda los ids de sus clientes. Un cliente puede estar en más de un grupo.
import { useCallback, useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

export const useGruposClientes = () => {
  const [grupos, setGrupos] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => onSnapshot(
    collection(db, 'pedidos_grupos'),
    (s) => setGrupos(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''))),
    (e) => { console.error('Error en los grupos de clientes:', e); setError(e.message); },
  ), []);

  const crearGrupo = useCallback((datos) => addDoc(collection(db, 'pedidos_grupos'), {
    nombre: 'Grupo nuevo', tipo: 'otro', color: '#6A8899', descripcion: '', miembros: [], ...datos,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }), []);
  const cambiarGrupo = useCallback((id, cambios) => updateDoc(doc(db, 'pedidos_grupos', id), { ...cambios, updatedAt: serverTimestamp() }), []);
  const borrarGrupo = useCallback((id) => deleteDoc(doc(db, 'pedidos_grupos', id)), []);

  return { grupos, error, crearGrupo, cambiarGrupo, borrarGrupo };
};
