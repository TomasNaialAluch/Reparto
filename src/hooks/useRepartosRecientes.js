// Repartos de Mi Reparto de los últimos días (por defecto 45), para ofrecerlos como boletas de venta.
// Solo se piden los recientes: no se baja el historial entero.
import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

export const DIAS_REPARTOS = 45;

export const useRepartosRecientes = (dias = DIAS_REPARTOS, { activo = true } = {}) => {
  const [repartos, setRepartos] = useState([]);
  useEffect(() => {
    if (!activo) return undefined;
    const d = new Date(); d.setDate(d.getDate() - dias);
    const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return onSnapshot(query(collection(db, 'repartos'), where('date', '>=', desde)),
      (snap) => setRepartos(snap.docs.map((x) => ({ id: x.id, ...x.data() }))),
      (e) => console.error('Error al cargar repartos recientes:', e));
  }, [dias, activo]);
  return { repartos };
};
