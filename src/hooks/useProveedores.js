// Hook personalizado para Proveedores
import { useState, useEffect } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';
import { actualizarProveedor, crearProveedor, eliminarProveedor } from '../acciones/listas';

export const useProveedores = () => {
  const [proveedores, setProveedores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    try {
      const q = query(collection(db, 'proveedores'), orderBy('nombre', 'asc'));
      const unsubscribe = onSnapshot(
        q,
        (querySnapshot) => {
          const lista = [];
          querySnapshot.forEach((doc) => {
            lista.push({ id: doc.id, ...doc.data() });
          });
          setProveedores(lista);
          setLoading(false);
          setError(null);
        },
        (err) => {
          console.error('Error al cargar proveedores:', err);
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
    proveedores,
    loading,
    error,
    crearProveedor,
    actualizarProveedor,
    eliminarProveedor
  };
};
