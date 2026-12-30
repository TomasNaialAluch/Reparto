// Stock real contado en la cámara. Cómo se guarda: src/utils/stockReal.js
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { claveCorte } from '../utils/stockReal';

/** Anota un conteo: queda en el historial y pisa el último de ese corte. */
export const contarStock = async ({ corte, corteId = null, kg, fecha, nota = '', por, nombre = '' }) => {
  const clave = claveCorte(corte);
  if (!clave) throw new Error('Falta el corte.');
  const lote = writeBatch(db);
  const base = { corte, corteId, kg, fecha, por, nombre };
  lote.set(doc(collection(db, 'stock_conteos')), { ...base, nota: String(nota || '').slice(0, 200), creado: serverTimestamp() });
  lote.set(doc(db, 'stock_real', clave), { ...base, actualizado: serverTimestamp() });
  await lote.commit();
};
