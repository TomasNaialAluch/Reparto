// Hook personalizado para Prónelis/Paquetes
import { useState, useEffect } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';
import { actualizarPronelis, crearPronelis, eliminarPronelis } from '../acciones/listas';

export const usePronelis = () => {
  const [pronelis, setPronelis] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    try {
      const q = query(collection(db, 'pronelis'), orderBy('nombre', 'asc'));
      const unsubscribe = onSnapshot(
        q,
        (querySnapshot) => {
          const lista = [];
          querySnapshot.forEach((doc) => {
            lista.push({ id: doc.id, ...doc.data() });
          });
          setPronelis(lista);
          setLoading(false);
          setError(null);
        },
        (err) => {
          console.error('Error al cargar prónelis:', err);
          setError(err.message);
          setLoading(false);
        }
      );
      return () => unsubscribe();
    } catch (err) {
      console.error('Error al configurar listener:', err);
      setError(err.message);
      setLoading(false);
    }
  }, []);

  return {
    pronelis,
    loading,
    error,
    crearPronelis,
    actualizarPronelis,
    eliminarPronelis
  };
};
