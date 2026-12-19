// Boletas de venta (de La Trinidad hacia el cliente). Colección `boletas_venta`.
// Ver utils/boletasVenta.js para las reglas. Acá solo se habla con Firestore.
import { useEffect, useState, useCallback } from 'react';
import {
  collection, doc, onSnapshot, addDoc, runTransaction, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { estaFacturada } from '../utils/boletasVenta';

const COLECCION = 'boletas_venta';

/** Error con el que se avisa que alguien (otra ventana, otra persona) ya facturó la boleta. */
export class BoletaYaFacturadaError extends Error {
  constructor(boleta) {
    super(`La boleta de ${boleta?.clienteNombre || 'este cliente'} ya fue facturada (${boleta?.factura?.numero || ''}).`.replace(' ()', ''));
    this.name = 'BoletaYaFacturadaError';
  }
}

export const useBoletasVenta = () => {
  const [boletas, setBoletas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, COLECCION),
      (snap) => { setBoletas(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); setError(null); },
      (err) => { console.error('Error al cargar boletas de venta:', err); setError(err.message); setLoading(false); }
    );
    return unsub;
  }, []);

  /** Crea una boleta nueva hecha en Facturación. */
  const crearBoleta = useCallback(async (datos) => {
    const ref = await addDoc(collection(db, COLECCION), { ...datos, factura: null, createdAt: serverTimestamp() });
    return ref.id;
  }, []);

  /**
   * Emite una factura sobre una o varias boletas, todo en UNA transacción:
   *  1) vuelve a leer cada boleta y si alguna ya tiene factura, corta (no se factura dos veces);
   *  2) las filas de Mi Reparto que todavía no eran boleta propia se guardan con su id fijo;
   *  3) toma el próximo número de un contador compartido (dos ventanas o dos personas no repiten número);
   *  4) crea la factura y marca cada boleta con { id, numero, tipo }.
   * `facturaBase` trae todo menos `numero`; `minimoNumero` es el siguiente según la lista que se ve.
   */
  const emitirFactura = useCallback(async ({ boletas: filas, facturaBase, minimoNumero = 1 }) => {
    return runTransaction(db, async (tx) => {
      const refs = filas.map((f) => doc(db, COLECCION, f.id));
      const snaps = await Promise.all(refs.map((r) => tx.get(r)));
      const contadorRef = doc(db, 'facturacion_config', 'contador');
      const contadorSnap = await tx.get(contadorRef);

      snaps.forEach((s, i) => {
        if (s.exists() && estaFacturada(s.data())) throw new BoletaYaFacturadaError({ id: s.id, ...s.data() });
        if (!s.exists() && estaFacturada(filas[i])) throw new BoletaYaFacturadaError(filas[i]);
      });

      const numero = Math.max(Number(contadorSnap.data()?.ultimo) || 0, minimoNumero - 1) + 1;
      const facturaRef = doc(collection(db, 'facturacion_facturas'));
      const factura = { ...facturaBase, numero, boletaIds: filas.map((f) => f.id), origen: 'boleta', createdAt: serverTimestamp() };
      tx.set(facturaRef, factura);
      tx.set(contadorRef, { ultimo: numero }, { merge: true });

      const marca = { id: facturaRef.id, numero, tipo: facturaBase.tipo, fecha: facturaBase.fecha };
      filas.forEach((f, i) => {
        if (snaps[i].exists()) tx.update(refs[i], { factura: marca, updatedAt: serverTimestamp() });
        else {
          const { soloMonto: _s, ...datos } = f; // fila de Mi Reparto que pasa a ser boleta propia
          delete datos.id;
          tx.set(refs[i], { ...datos, factura: marca, createdAt: serverTimestamp() });
        }
      });
      return { id: facturaRef.id, numero };
    });
  }, []);

  return { boletas, loading, error, crearBoleta, emitirFactura };
};
