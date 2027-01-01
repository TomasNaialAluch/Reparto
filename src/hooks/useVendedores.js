// Los vendedores (`pedidos_config/vendedores`). Un solo documento, así que mirarlo en vivo no pesa.
import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { armarVendedores, vendedoresActivos } from '../utils/vendedores';

export const useVendedores = () => {
  const [lista, setLista] = useState([]);
  useEffect(() => onSnapshot(doc(db, 'pedidos_config', 'vendedores'), (s) => setLista(s.data()?.lista || []), (e) => console.error('Vendedores:', e)), []);
  return useMemo(() => {
    const vendedores = armarVendedores(lista);
    return { vendedores, activos: vendedoresActivos(vendedores), vendedorDe: (id) => vendedores.find((v) => v.id === id) || null };
  }, [lista]);
};
