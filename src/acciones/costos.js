// Costo por kg cargado a mano (`costos_cortes`), para los cortes que no se compran sueltos. Solo un gerente lo ve y lo cambia
// (por eso no va en `cortes`, que lo leen quienes pesan y quienes facturan). Cómo se usa: utils/ganancias.js.
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { getLocalDateString } from '../utils/date';

/** Vale desde `desde` en adelante: las semanas de antes siguen con el costo que tenían. */
export const guardarCosto = async ({ clave, nombre, precioKg, desde = getLocalDateString() }) => {
  const precio = Number(precioKg);
  if (!clave) throw new Error('Falta el corte.');
  if (!(precio > 0)) throw new Error('Escribí cuánto cuesta el kilo.');
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'costos_cortes', clave);
    const precios = ((await tx.get(ref)).data()?.precios || []).filter((p) => p.desde !== desde);
    tx.set(ref, { nombre, precios: [...precios, { desde, precioKg: precio }], updatedAt: serverTimestamp() });
  });
};
