// Boletas de venta (de La Trinidad hacia el cliente). Colección `boletas_venta`.
// Ver utils/boletasVenta.js para las reglas. Acá solo se habla con Firestore.
import { useEffect, useState, useCallback } from 'react';
import {
  collection, doc, onSnapshot, addDoc, runTransaction, serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { estaFacturada } from '../utils/boletasVenta';
import { entradaActividad, motivoNoAnulable, errorMotivo, boletasALiberar } from '../utils/anulacion';

const usuarioActual = () => auth.currentUser?.displayName || auth.currentUser?.email || 'sin identificar';
const ACTIVIDAD = 'facturacion_actividad';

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
    await addDoc(collection(db, ACTIVIDAD), entradaActividad({ accion: 'boleta_creada', usuario: usuarioActual(), detalle: `${datos.clienteNombre} · $ ${datos.total}`, refId: ref.id }));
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
      tx.set(doc(collection(db, ACTIVIDAD)), entradaActividad({ accion: 'factura_emitida', usuario: usuarioActual(), detalle: `${facturaBase.tipo} ${String(numero).padStart(8, '0')} · ${facturaBase.clienteNombre} · $ ${facturaBase.total}`, refId: facturaRef.id }));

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

  /**
   * Anula una factura con nota de crédito, en una sola transacción: la marca como anulada (no se borra),
   * toma el próximo número de nota de crédito, libera sus boletas y deja constancia en el registro.
   */
  const anularFactura = useCallback(async ({ factura, motivo }) => {
    const problema = motivoNoAnulable(factura) || errorMotivo(motivo);
    if (problema) throw new Error(problema);
    return runTransaction(db, async (tx) => {
      const facturaRef = doc(db, 'facturacion_facturas', factura.id);
      const fSnap = await tx.get(facturaRef);
      if (!fSnap.exists()) throw new Error('La factura no existe.');
      if (fSnap.data().anulada) throw new Error('Esta factura ya fue anulada.');
      const refs = (fSnap.data().boletaIds || []).map((id) => doc(db, COLECCION, id));
      const bSnaps = await Promise.all(refs.map((r) => tx.get(r)));
      const ncRef = doc(db, 'facturacion_config', 'contador_nc');
      const ncSnap = await tx.get(ncRef);

      const numero = (Number(ncSnap.data()?.ultimo) || 0) + 1;
      const usuario = usuarioActual();
      const anulada = { numero, motivo: String(motivo).trim(), usuario, fecha: new Date().toISOString() };
      tx.update(facturaRef, { anulada });
      tx.set(doc(collection(db, 'facturacion_notas_credito')), {
        numero, facturaId: factura.id, facturaNumero: factura.numero, tipo: factura.tipo, total: factura.total,
        clienteNombre: factura.clienteNombre, motivo: anulada.motivo, usuario, fecha: anulada.fecha,
      });
      tx.set(ncRef, { ultimo: numero }, { merge: true });
      const libres = boletasALiberar(bSnaps.filter((s) => s.exists()).map((s) => ({ id: s.id, ...s.data() })), factura.id);
      libres.forEach((b) => tx.update(doc(db, COLECCION, b.id), { factura: null, facturaAnterior: b.factura, updatedAt: serverTimestamp() }));
      tx.set(doc(collection(db, ACTIVIDAD)), entradaActividad({
        accion: 'factura_anulada', usuario, refId: factura.id,
        detalle: `${factura.tipo} ${String(factura.numero).padStart(8, '0')} · ${factura.clienteNombre} · NC ${numero} · ${anulada.motivo}`,
      }));
      return { numero };
    });
  }, []);

  return { boletas, loading, error, crearBoleta, emitirFactura, anularFactura };
};
