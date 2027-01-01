// Lo que va informando el chofer hoy, en vivo, para la app de gerentes. Primero mira si hay repartos (dos o tres fichas) y
// solo entonces escucha los pedidos de esos repartos.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { novedadesDeReparto } from '../utils/novedadesReparto';
import { resumenReparto } from '../utils/entregas';
import { useRepartosPedidos } from './useRepartosPedidos';

export const useNovedadesReparto = (fecha) => {
  const { repartos } = useRepartosPedidos(fecha);
  const clave = repartos.slice(0, 30).map((r) => r.id).sort().join('|'); // Firestore admite hasta 30 en una consulta
  const [docs, setDocs] = useState({ clave: '', pedidos: [], error: false });
  useEffect(() => {
    if (!clave) return undefined;
    return onSnapshot(query(collection(db, 'pedidos'), where('repartoId', 'in', clave.split('|'))),
      (s) => setDocs({ clave, pedidos: s.docs.map((d) => ({ id: d.id, ...d.data() })), error: false }),
      (e) => { console.error('Novedades del reparto:', e); setDocs({ clave, pedidos: [], error: true }); });
  }, [clave]);
  const pedidos = useMemo(() => (docs.clave === clave ? docs.pedidos : []), [docs, clave]);
  const novedades = useMemo(() => novedadesDeReparto(pedidos), [pedidos]);
  const resumen = useMemo(() => resumenReparto(pedidos), [pedidos]);
  return { repartos, novedades, resumen, loading: !!clave && docs.clave !== clave, error: docs.error };
};
