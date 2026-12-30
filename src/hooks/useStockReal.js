// Stock real contado por el operario. Cómo se guarda: src/utils/stockReal.js
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { claveCorte } from '../utils/stockReal';

/** El último conteo de cada corte: { [claveCorte]: { corte, kg, fecha, por, nombre } } (un documento por corte, no el historial). */
export const useStockReal = () => {
  const [docs, setDocs] = useState([]);
  const [cargando, setCargando] = useState(true);
  useEffect(() => onSnapshot(collection(db, 'stock_real'),
    (s) => { setDocs(s.docs.map((d) => ({ clave: d.id, ...d.data() }))); setCargando(false); },
    (e) => { console.error('Error al leer el stock real:', e); setCargando(false); }), []);
  const porClave = useMemo(() => Object.fromEntries(docs.map((d) => [d.clave, d])), [docs]);

  /** Anota un conteo: queda en el historial y pisa el último de ese corte. */
  const contar = useCallback(async ({ corte, corteId = null, kg, fecha, nota = '', por, nombre = '' }) => {
    const clave = claveCorte(corte);
    if (!clave) throw new Error('Falta el corte.');
    const lote = writeBatch(db);
    const base = { corte, corteId, kg, fecha, por, nombre };
    lote.set(doc(collection(db, 'stock_conteos')), { ...base, nota: String(nota || '').slice(0, 200), creado: serverTimestamp() });
    lote.set(doc(db, 'stock_real', clave), { ...base, actualizado: serverTimestamp() });
    await lote.commit();
  }, []);

  return { porClave, cargando, contar };
};
