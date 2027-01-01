// Lo que mandó o cargó el operario, en vivo, para la app de gerentes. Son dos escuchas chicas: las ventas sin revisar y los
// pedidos donde cargó kilos hoy. No se baja nada más.
import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { gruposDeCarga, ventasPorRevisar } from '../utils/ventasOperario';

const useEscucha = (armar, clave) => {
  const [estado, setEstado] = useState({ docs: [], loading: true, error: false });
  useEffect(() => onSnapshot(armar(),
    (s) => setEstado({ docs: s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })), loading: false, error: false }),
    (e) => { console.error('Ventas del operario:', e); setEstado({ docs: [], loading: false, error: true }); }), [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return estado;
};

export const useVentasOperario = (hoy) => {
  const ventas = useEscucha(() => query(collection(db, 'pedidos'), where('revision.estado', '==', 'pendiente'), limit(100)), 'ventas');
  const cargas = useEscucha(() => query(collection(db, 'pedidos'), where('cargaOperario.en', '>=', Timestamp.fromDate(new Date(`${hoy}T00:00:00`))),
    orderBy('cargaOperario.en', 'desc'), limit(100)), hoy);
  return {
    ventas: useMemo(() => ventasPorRevisar(ventas.docs), [ventas.docs]),
    cargas: useMemo(() => gruposDeCarga(cargas.docs), [cargas.docs]),
    loading: ventas.loading || cargas.loading, error: ventas.error || cargas.error,
  };
};
