// Registro de actividad de Facturación (quién hizo qué y cuándo). Solo se agrega, nunca se edita ni se borra.
import { useEffect, useState } from 'react';
import { collection, onSnapshot, addDoc } from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { entradaActividad } from '../utils/anulacion';

/** Deja una línea en el registro (para lo que se guarda fuera de una transacción). */
export const registrarActividad = (accion, detalle, refId = null) => addDoc(collection(db, 'facturacion_actividad'),
  entradaActividad({ accion, usuario: auth.currentUser?.displayName || auth.currentUser?.email, detalle, refId }));

export const useActividadFacturacion = () => {
  const [entradas, setEntradas] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => onSnapshot(
    collection(db, 'facturacion_actividad'),
    (snap) => {
      setEntradas(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))));
      setLoading(false);
    },
    () => setLoading(false)
  ), []);
  return { entradas, loading };
};
