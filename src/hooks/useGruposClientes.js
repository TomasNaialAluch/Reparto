// Grupos de clientes (`pedidos_grupos`): por zona, varios locales de una misma empresa, carnicerías de un barrio, etc.
// Cada grupo guarda los ids de sus clientes. Un cliente puede estar en más de un grupo.
import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { borrarGrupo, cambiarGrupo, crearGrupo } from '../acciones/contactos';

export const useGruposClientes = () => {
  const [grupos, setGrupos] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => onSnapshot(
    collection(db, 'pedidos_grupos'),
    (s) => setGrupos(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''))),
    (e) => { console.error('Error en los grupos de clientes:', e); setError(e.message); },
  ), []);

  return { grupos, error, crearGrupo, cambiarGrupo, borrarGrupo };
};
