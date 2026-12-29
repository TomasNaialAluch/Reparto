// Boletas de venta (de La Trinidad hacia el cliente). Colección `boletas_venta`.
// Ver utils/boletasVenta.js para las reglas. Acá solo se habla con Firestore.
import { useEffect, useState, useCallback } from 'react';
import {
  collection, deleteField, doc, onSnapshot, addDoc, runTransaction, serverTimestamp, query, where, orderBy, limit, getDocs,
} from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { DIAS_REPARTOS } from './useRepartosRecientes';
import { estaFacturada, motivoNoAnulableBoleta, motivoNoBorrable, motivoNoEditable } from '../utils/boletasVenta';
import { entradaActividad, motivoNoAnulable, errorMotivo, boletasALiberar } from '../utils/anulacion';

const usuarioActual = () => auth.currentUser?.displayName || auth.currentUser?.email || 'sin identificar';
const ACTIVIDAD = 'facturacion_actividad';

const COLECCION = 'boletas_venta';
const LOTE_FACTURADAS = 50;
const MAX_SIN_FACTURAR = 5000; // tope de seguridad; la lista muestra de a poco (ver BoletasTab)

/** Último número emitido, consultado a la base (una sola factura, la de mayor número). */
export const ultimoNumeroEmitido = async () => {
  const snap = await getDocs(query(collection(db, 'facturacion_facturas'), orderBy('numero', 'desc'), limit(1)));
  return snap.empty ? 0 : Number(snap.docs[0].data().numero) || 0;
};

/** Error con el que se avisa que alguien (otra ventana, otra persona) ya facturó la boleta. */
export class BoletaYaFacturadaError extends Error {
  constructor(boleta) {
    super(`La boleta de ${boleta?.clienteNombre || 'este cliente'} ya fue facturada (${boleta?.factura?.numero || ''}).`.replace(' ()', ''));
    this.name = 'BoletaYaFacturadaError';
  }
}

/** Crea una boleta de venta nueva (y deja asentado quién la creó). Se usa desde Facturación y desde Pedidos. */
export const crearBoletaDeVenta = async (datos) => {
  const ref = await addDoc(collection(db, COLECCION), { ...datos, factura: null, createdAt: serverTimestamp() });
  await addDoc(collection(db, ACTIVIDAD), entradaActividad({ accion: 'boleta_creada', usuario: usuarioActual(), detalle: `${datos.clienteNombre} · $ ${datos.total}`, refId: ref.id }));
  return ref.id;
};

/**
 * Emite una factura sobre una o varias boletas en UNA transacción (ver el comentario de `emitirFactura` en el hook).
 * Está afuera del hook para que también la use el asistente al confirmar una factura.
 */
export const emitirFacturaBoletas = async ({ boletas: filas, facturaBase }) => {
  const minimoNumero = (await ultimoNumeroEmitido()) + 1;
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
};

export const useBoletasVenta = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Solo se traen las SIN facturar (son pocas: salen de la lista al facturarse) y, aparte, las últimas facturadas.
  // Nunca la colección entera.
  const [limiteFacturadas, setLimiteFacturadas] = useState(LOTE_FACTURADAS);
  const [sinFacturar, setSinFacturar] = useState([]);
  const [facturadas, setFacturadas] = useState([]);
  const [hayMasFacturadas, setHayMasFacturadas] = useState(false);

  useEffect(() => onSnapshot(
    query(collection(db, COLECCION), where('factura', '==', null), limit(MAX_SIN_FACTURAR)),
    (snap) => { setSinFacturar(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); setError(null); },
    (err) => { console.error('Error al cargar boletas de venta:', err); setError(err.message); setLoading(false); }
  ), []);

  useEffect(() => onSnapshot(
    query(collection(db, COLECCION), orderBy('factura.fecha', 'desc'), limit(limiteFacturadas + 1)),
    (snap) => {
      setHayMasFacturadas(snap.docs.length > limiteFacturadas);
      setFacturadas(snap.docs.slice(0, limiteFacturadas).map((d) => ({ id: d.id, ...d.data() })));
    },
    (err) => console.error('Error al cargar boletas facturadas:', err)
  ), [limiteFacturadas]);

  // Todas las boletas de la misma ventana de días que los repartos que se ofrecen: así una fila de Mi Reparto
  // nunca aparece "sin facturar" si su boleta ya fue facturada.
  const [recientes, setRecientes] = useState([]);
  useEffect(() => {
    const d = new Date(); d.setDate(d.getDate() - DIAS_REPARTOS);
    const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return onSnapshot(query(collection(db, COLECCION), where('fecha', '>=', desde)),
      (snap) => setRecientes(snap.docs.map((x) => ({ id: x.id, ...x.data() }))),
      (err) => console.error('Error al cargar boletas recientes:', err));
  }, []);

  const boletas = [...new Map([...facturadas, ...recientes, ...sinFacturar].map((b) => [b.id, b])).values()];
  const verMasFacturadas = useCallback(() => setLimiteFacturadas((n) => n + LOTE_FACTURADAS), []);

  /** Le carga los kilos a una boleta que vino de Mi Reparto (solo monto). Usa el mismo id: no crea otra boleta. */
  const cargarKilos = useCallback(async (id, datos) => {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, COLECCION, id);
      const snap = await tx.get(ref);
      if (snap.exists() && estaFacturada(snap.data())) throw new BoletaYaFacturadaError({ id, ...snap.data() });
      tx.set(ref, { ...datos, factura: null, updatedAt: serverTimestamp(), ...(snap.exists() ? {} : { createdAt: serverTimestamp() }) }, { merge: true });
      tx.set(doc(collection(db, ACTIVIDAD)), entradaActividad({ accion: 'boleta_creada', usuario: usuarioActual(), detalle: `Kilos cargados · ${datos.clienteNombre} · $ ${datos.total}`, refId: id }));
    });
  }, []);

  /** Crea una boleta nueva hecha en Facturación. */
  const crearBoleta = useCallback((datos) => crearBoletaDeVenta(datos), []);

  /**
   * Emite una factura sobre una o varias boletas, todo en UNA transacción:
   *  1) vuelve a leer cada boleta y si alguna ya tiene factura, corta (no se factura dos veces);
   *  2) las filas de Mi Reparto que todavía no eran boleta propia se guardan con su id fijo;
   *  3) toma el próximo número de un contador compartido (dos ventanas o dos personas no repiten número);
   *  4) crea la factura y marca cada boleta con { id, numero, tipo }.
   * `facturaBase` trae todo menos `numero`; `minimoNumero` es el siguiente según la lista que se ve.
   */
  const emitirFactura = useCallback(emitirFacturaBoletas, []);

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

  /** Factura cargada a mano (sin boleta): mismo contador y misma transacción, así nunca se repite un número. */
  const emitirFacturaManual = useCallback(async (facturaBase) => {
    const minimoNumero = (await ultimoNumeroEmitido()) + 1;
    return runTransaction(db, async (tx) => {
      const contadorRef = doc(db, 'facturacion_config', 'contador');
      const contadorSnap = await tx.get(contadorRef);
      const numero = Math.max(Number(contadorSnap.data()?.ultimo) || 0, minimoNumero - 1) + 1;
      const facturaRef = doc(collection(db, 'facturacion_facturas'));
      tx.set(facturaRef, { ...facturaBase, numero, origen: 'manual', createdAt: serverTimestamp() });
      tx.set(contadorRef, { ultimo: numero }, { merge: true });
      return { id: facturaRef.id, numero };
    });
  }, []);

  /**
   * Corre un cambio sobre una boleta que ya existe, en una transacción: la vuelve a leer (por si alguien la facturó o
   * la cambió mientras tanto), valida con `validar`, aplica `cambios`, suelta el pedido si hace falta y deja constancia.
   */
  const cambiarBoleta = useCallback(async (id, { validar, cambios, borrar = false, soltarPedido = false, accion, detalle }) => {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, COLECCION, id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('La boleta ya no existe.');
      const actual = { id, ...snap.data() };
      const problema = validar(actual);
      if (problema) throw new Error(problema);
      // Si vino de un pedido, el pedido vuelve a quedar disponible para pasar a boleta.
      const pedidoRef = soltarPedido && actual.pedidoId ? doc(db, 'pedidos', actual.pedidoId) : null;
      const pedidoSnap = pedidoRef ? await tx.get(pedidoRef) : null;
      if (borrar) tx.delete(ref); else tx.update(ref, { ...cambios, updatedAt: serverTimestamp() });
      if (pedidoSnap?.exists() && pedidoSnap.data().boletaId === id) {
        tx.update(pedidoRef, { boletaId: deleteField(), boletaTotal: deleteField(), updatedAt: serverTimestamp() });
      }
      tx.set(doc(collection(db, ACTIVIDAD)), entradaActividad({ accion, usuario: usuarioActual(), detalle: detalle(actual), refId: id }));
    });
  }, []);

  /** Edita cliente, renglones, kilos, precios y fecha de una boleta sin facturar. */
  const editarBoleta = useCallback((id, datos) => cambiarBoleta(id, {
    validar: motivoNoEditable,
    cambios: { clienteId: datos.clienteId, clienteNombre: datos.clienteNombre, fecha: datos.fecha, renglones: datos.renglones, ajustes: datos.ajustes || [], subtotal: datos.subtotal ?? datos.total, aPagar: datos.aPagar ?? null, total: datos.total, editadaEn: new Date().toISOString(), editadaPor: usuarioActual() },
    accion: 'boleta_editada',
    detalle: (antes) => `${antes.clienteNombre} · $ ${antes.total} → ${datos.clienteNombre} · $ ${datos.total}`,
  }), [cambiarBoleta]);

  /** Anula una boleta: queda en la lista marcada, no suma a los totales y su pedido vuelve a estar disponible. */
  const anularBoleta = useCallback((id, motivo) => {
    const falta = errorMotivo(motivo);
    if (falta) return Promise.reject(new Error(falta));
    return cambiarBoleta(id, {
      validar: motivoNoAnulableBoleta, soltarPedido: true,
      cambios: { anulada: true, anuladaEn: new Date().toISOString(), anuladaPor: usuarioActual(), motivoAnulacion: String(motivo).trim() },
      accion: 'boleta_anulada',
      detalle: (b) => `${b.clienteNombre} · $ ${b.total} · motivo: ${String(motivo).trim()}`,
    });
  }, [cambiarBoleta]);

  /** Borra una boleta de verdad (una facturada no se borra), sin motivo y sin copia. Solo queda un renglón de quién y cuándo en el registro. */
  const borrarBoleta = useCallback((id) => {
    return cambiarBoleta(id, {
      validar: motivoNoBorrable, borrar: true, soltarPedido: true,
      accion: 'boleta_borrada',
      detalle: () => 'Boleta de venta borrada',
    });
  }, [cambiarBoleta]);

  return { boletas, loading, error, hayMasFacturadas, verMasFacturadas, crearBoleta, cargarKilos, editarBoleta, anularBoleta, borrarBoleta, emitirFactura, emitirFacturaManual, anularFactura };
};
