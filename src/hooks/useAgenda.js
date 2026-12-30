// Agenda del día. Colección compartida `agenda`: un documento por tarea, con su fecha.
// Se guarda por fecha (no por semana), así el calendario puede abrir cualquier día.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import * as acciones from '../acciones/agenda';
import { ordenarTareas } from '../utils/agenda';

const COLECCION = 'agenda';
const { alternarHecha, alternarAlarma, marcarAvisada, posponer, moverAFecha, eliminarTarea } = acciones;

/**
 * @param {string} fecha  día a mostrar (YYYY-MM-DD)
 * @param {{ anteriores?: boolean }} opciones  `anteriores`: también trae las pendientes de días previos
 *   `activo`: en false no pide nada (a quien no es gerente la base se la niega)
 */
export const useAgenda = (fecha, { anteriores = false, activo = true } = {}) => {
  const [delDia, setDelDia] = useState([]);
  const [sinHacer, setSinHacer] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activo) return undefined;
    setLoading(true);
    const q = query(collection(db, COLECCION), where('fecha', '==', fecha));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setDelDia(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error('Error al cargar la agenda:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [fecha, activo]);

  // Pendientes de cualquier día: un solo filtro de igualdad (sin índice); lo anterior se filtra acá.
  useEffect(() => {
    if (!anteriores || !activo) return undefined;
    const q = query(collection(db, COLECCION), where('hecha', '==', false));
    const unsub = onSnapshot(
      q,
      (snap) => setSinHacer(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Error al cargar pendientes anteriores:', err)
    );
    return () => unsub();
  }, [anteriores, activo]);

  const tareas = useMemo(() => ordenarTareas(delDia), [delDia]);
  const pendientesAnteriores = useMemo(
    () => sinHacer
      .filter((t) => t.fecha < fecha)
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.hora || '').localeCompare(String(b.hora || ''))),
    [sinHacer, fecha]
  );

  const agregarTarea = useCallback((datos) => acciones.agregarTarea(fecha, datos), [fecha]);

  return {
    tareas, pendientesAnteriores, loading,
    agregarTarea, alternarHecha, alternarAlarma, marcarAvisada, posponer, moverAFecha, eliminarTarea,
  };
};
