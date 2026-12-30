// Pesadas de balanza del día. Colección compartida `pesadas`: un documento por pesada
// (un camión / proveedor) con el detalle de cada pesada individual.
//
// Cada kg se agrega con arrayUnion y se quita con arrayRemove, así dos personas
// pesando a la vez no se pisan (no se reescribe la lista completa).
// La validación de textos sin reconocer sí reescribe la lista, pero dentro de una transacción.
import { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  agregarItemsPesada, armarItemPesada, cambiarEstado, crearPesadaDoc, eliminarPesadaVacia, guardarRemito, habilitarReingreso, marcarIngresada, quitarKg, resolverTexto,
} from '../acciones/pesadas';

const COLECCION = 'pesadas';

/** Agrega una pesada individual y devuelve cómo quedó guardada. */
const agregarKg = async (pesadaId, datos) => {
  const item = armarItemPesada(datos);
  await agregarItemsPesada(pesadaId, [item]);
  return item;
};

export const usePesadas = (fecha, { activo = true } = {}) => {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!activo) return undefined; // sin permiso de kilos la base las niega
    setLoading(true);
    // Un solo filtro de igualdad: no necesita índice compuesto.
    const q = query(collection(db, COLECCION), where('fecha', '==', fecha));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error al cargar pesadas:', err);
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [fecha, activo]);

  // Orden estable: por orden de creación (la más vieja primero).
  const pesadas = useMemo(
    () => [...docs].sort((a, b) => String(a.creada || '').localeCompare(String(b.creada || ''))),
    [docs]
  );

  const crearPesada = useCallback(
    ({ proveedor, proveedorId = null, remitoNumero = '' }) => crearPesadaDoc({ fecha, proveedor, proveedorId, remitoNumero }),
    [fecha]
  );

  return {
    pesadas, loading, error,
    crearPesada, agregarKg, quitarKg, resolverTexto, marcarIngresada, eliminarPesadaVacia,
    cambiarEstado, habilitarReingreso, guardarRemito,
  };
};
