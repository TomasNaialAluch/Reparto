// Desde qué día cuentan los saldos (ver utils/corteSaldos). Un solo documento chico: lo miran todas las pantallas de cuentas.
import { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';

const ref = () => doc(db, 'config', 'arranque');

export const leerCorte = async () => (await getDoc(ref())).data()?.desde || null;

/** { desde: 'AAAA-MM-DD' | null, loading } */
export const useCorteSaldos = () => {
  const [estado, setEstado] = useState({ desde: null, loading: true });
  useEffect(() => onSnapshot(ref(), (s) => setEstado({ desde: s.data()?.desde || null, loading: false }),
    (e) => { console.error('No se pudo leer desde cuándo cuentan los saldos:', e); setEstado({ desde: null, loading: false }); }), []);
  return estado;
};
