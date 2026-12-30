// Registro de actividad de Facturación (quién hizo qué y cuándo). Solo se agrega, nunca se edita ni se borra.
import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase/config';

export { registrarActividad } from '../acciones/boletas';

const LOTE = 50;

/** Últimas entradas, de a 50 (más nuevas primero). "Ver más" pide otras 50; nunca se baja todo el registro. */
export const useActividadFacturacion = () => {
  const [entradas, setEntradas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [limite, setLimite] = useState(LOTE);
  const [hayMas, setHayMas] = useState(false);
  useEffect(() => onSnapshot(
    query(collection(db, 'facturacion_actividad'), orderBy('fecha', 'desc'), limit(limite + 1)),
    (snap) => {
      setHayMas(snap.docs.length > limite);
      setEntradas(snap.docs.slice(0, limite).map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    },
    () => setLoading(false)
  ), [limite]);
  return { entradas, loading, hayMas, verMas: () => setLimite((n) => n + LOTE) };
};
