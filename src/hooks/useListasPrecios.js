// Hook personalizado para Listas de Precios
import { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';
import { actualizarLista, crearLista, eliminarLista } from '../acciones/listas';

export const useListasPrecios = () => {
  const [listas, setListas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    try {
      const q = query(collection(db, 'listasPrecios'), orderBy('fecha', 'desc'));
      const unsubscribe = onSnapshot(
        q,
        (querySnapshot) => {
          const lista = [];
          querySnapshot.forEach((doc) => {
            lista.push({ id: doc.id, ...doc.data() });
          });
          setListas(lista);
          setLoading(false);
          setError(null);
        },
        (err) => {
          console.error('Error al cargar listas de precios:', err);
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

  // Agrupar listas por nombre de prónelis para la comparación
  const pronelisAgrupadas = useMemo(() => {
    const agrupadas = {};
    listas.forEach(lista => {
      const nombre = lista.nombrePrónelis || lista.nombrePronelis || 'Sin nombre';
      if (!agrupadas[nombre]) {
        agrupadas[nombre] = [];
      }
      agrupadas[nombre].push(lista);
    });
    return agrupadas;
  }, [listas]);

  return {
    listas,
    pronelisAgrupadas,
    loading,
    error,
    crearLista,
    actualizarLista,
    eliminarLista
  };
};
