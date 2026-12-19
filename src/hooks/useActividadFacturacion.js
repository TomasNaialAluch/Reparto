// Registro de actividad de Facturación (quién hizo qué y cuándo). Solo se agrega, nunca se edita ni se borra.
import { useEffect, useState } from 'react';
import { collection, onSnapshot, addDoc, query, orderBy, limit } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { entradaActividad } from '../utils/anulacion';

/** Deja una línea en el registro (para lo que se guarda fuera de una transacción). */
export const registrarActividad = (accion, detalle, refId = null) => addDoc(collection(db, 'facturacion_actividad'),
  entradaActividad({ accion, usuario: auth.currentUser?.displayName || auth.currentUser?.email, detalle, refId }));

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
