// Catálogo de cortes de mercadería. Colección compartida `cortes`.
// Un corte creado una vez queda disponible siempre; se archiva, no se borra.
import { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import * as acciones from '../acciones/cortes';

const COLECCION = 'cortes';
const { cambiarCategoria, archivarCorte, reactivarCorte } = acciones;

export const useCortes = ({ activo = true } = {}) => {
  const [cortes, setCortes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activo) return undefined;
    const unsubscribe = onSnapshot(
      collection(db, COLECCION),
      (snap) => {
        setCortes(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error('Error al cargar cortes:', err);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [activo]);

  // Orden estable: primero los base (en su orden), después el resto por nombre.
  const ordenados = useMemo(
    () => [...cortes].sort((a, b) => {
      if (!!a.base !== !!b.base) return a.base ? -1 : 1;
      if (a.base && b.base) return (a.orden ?? 0) - (b.orden ?? 0);
      return (a.nombre || '').localeCompare(b.nombre || '', 'es');
    }),
    [cortes]
  );
  const activos = useMemo(() => ordenados.filter((c) => c.activo !== false), [ordenados]);

  // Lo que se guarda está en src/acciones/cortes.js (lo usa también el asistente).
  const buscarExacto = useCallback((nombre) => acciones.buscarCorteExacto(cortes, nombre), [cortes]);
  const crearCorte = useCallback((nombre, categoria = '') => acciones.crearCorte(cortes, nombre, categoria), [cortes]);
  const renombrarCorte = useCallback((id, nombre) => acciones.renombrarCorte(cortes, id, nombre), [cortes]);
  const agregarAlias = useCallback((id, texto) => acciones.agregarAlias(cortes, id, texto), [cortes]);

  const categorias = useMemo(() => {
    const set = new Set();
    activos.forEach((c) => { if (c.categoria) set.add(c.categoria); });
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [activos]);

  return {
    cortes: ordenados, activos, categorias, loading, buscarExacto,
    crearCorte, renombrarCorte, cambiarCategoria, archivarCorte, reactivarCorte, agregarAlias,
  };
};
