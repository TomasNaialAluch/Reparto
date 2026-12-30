// Días y zonas de reparto: un solo documento (`pedidos_config/zonas_reparto`) con { dias: { 1: 'Morón, Ituzaingó' } }.
// El bot lo lee para decirle al cliente qué día se reparte a su zona.
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { guardarDias } from '../acciones/zonas';

const REF = () => doc(db, 'pedidos_config', 'zonas_reparto');

export const useZonasReparto = () => {
  const [dias, setDias] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => onSnapshot(
    REF(),
    (snap) => setDias(snap.data()?.dias || {}),
    (err) => { console.error('Error en zonas de reparto:', err); setError(err.message); }
  ), []);

  return { dias, error, guardar: guardarDias };
};
