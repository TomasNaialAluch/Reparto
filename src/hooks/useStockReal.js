// Stock real contado por el operario. Cómo se guarda: src/utils/stockReal.js
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { contarStock } from '../acciones/stock';

/** El último conteo de cada corte: { [claveCorte]: { corte, kg, fecha, por, nombre } } (un documento por corte, no el historial). */
export const useStockReal = () => {
  const [docs, setDocs] = useState([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => onSnapshot(collection(db, 'stock_real'),
    (s) => { setDocs(s.docs.map((d) => ({ clave: d.id, ...d.data() }))); setCargando(false); },
    (e) => { console.error('Error al leer el stock real:', e); setCargando(false); }), []);
  const porClave = useMemo(() => Object.fromEntries(docs.map((d) => [d.clave, d])), [docs]);

  return { porClave, cargando, contar: contarStock };
};
