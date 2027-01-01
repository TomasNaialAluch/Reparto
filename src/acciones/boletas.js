// Boletas de venta y facturas (`boletas_venta`, `facturacion_*`). Las reglas están en utils/boletasVenta.js y utils/anulacion.js.
import {
  addDoc, collection, deleteField, doc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import { estaFacturada, motivoNoAnulableBoleta, motivoNoBorrable, motivoNoEditable, nuevaBoleta } from '../utils/boletasVenta';
import { getLocalDateString } from '../utils/date';
import { faltaRevisar } from '../utils/ventasOperario';
import { CANALES, selloDeVenta } from '../utils/vendedores';
import { leerUno } from './lecturas';
import { vincularBoleta } from './pedidos';
import { entradaActividad, motivoNoAnulable, errorMotivo, boletasALiberar } from '../utils/anulacion';

const usuarioActual = () => auth.currentUser?.displayName || auth.currentUser?.email || 'sin identificar';
const ACTIVIDAD = 'facturacion_actividad';

const COLECCION = 'boletas_venta';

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

/**
 * El vendedor y el canal que se le copian a una boleta, mirando la ficha del cliente. Nadie los tiene que cargar.
 * Si la ficha no se puede leer, la boleta se hace igual: la pantalla los saca del cliente (ver ventaDe).
 */
const selloPara = async ({ clienteId, clienteNombre, repartoId }, enReparto = false) => {
  try {
    return selloDeVenta({ cliente: (await leerUno('contactos', clienteId)) || { nombre: clienteNombre }, enReparto: enReparto || Boolean(repartoId) });
  } catch (e) { console.error('Vendedor de la boleta:', e); return {}; }
};

/** Crea una boleta de venta nueva (y deja asentado quién la creó). Se usa desde Facturación y desde Pedidos. */
export const crearBoletaDeVenta = async (datos, { enReparto = false } = {}) => {
  const ref = await addDoc(collection(db, COLECCION), { ...await selloPara(datos, enReparto), ...datos, factura: null, createdAt: serverTimestamp() });
  await addDoc(collection(db, ACTIVIDAD), entradaActividad({ accion: 'boleta_creada', usuario: usuarioActual(), detalle: `${datos.clienteNombre} · $ ${datos.total}`, refId: ref.id }));
  return ref.id;
};

/** Hace la boleta de un pedido con sus kilos y precios, y deja el pedido enlazado. No factura. */
export const boletaDePedido = async ({ pedido, cliente, renglones }) => {
  const actual = await leerUno('pedidos', pedido.id);
  if (!actual) throw new Error('El pedido ya no existe.');
  if (actual.boletaId) throw new Error('Ese pedido ya tiene su boleta.');
  const datos = { ...nuevaBoleta({ cliente, fecha: pedido.fecha || getLocalDateString(), renglones }), pedidoId: pedido.id };
  if (!datos.renglones.length) throw new Error('Faltan los kilos o los precios.');
  const boletaId = await crearBoletaDeVenta(datos, { enReparto: Boolean(actual.repartoId) });
  let aviso;
  try { await vincularBoleta(pedido.id, boletaId, datos.total, { revisada: faltaRevisar(actual) }); } catch (e) {
    // La boleta ya está: si se mostrara como error, un segundo intento haría otra igual.
    console.error(e);
    aviso = 'La boleta quedó hecha, pero el pedido no quedó enlazado. No la hagas de nuevo.';
  }
  return { boletaId, total: datos.total, aviso, boleta: { ...datos, id: boletaId } };
};

/**
 * Emite una factura sobre una o varias boletas en UNA transacción .
 *  1) vuelve a leer cada boleta y si alguna ya tiene factura, corta (no se factura dos veces);
 *  2) las filas de Mi Reparto que todavía no eran boleta propia se guardan con su id fijo;
 *  3) toma el próximo número de un contador compartido (dos ventanas o dos personas no repiten número);
 *  4) crea la factura y marca cada boleta con { id, numero, tipo }.
 * `facturaBase` trae todo menos `numero`.
 */
export const emitirFacturaBoletas = async ({ boletas: filas, facturaBase }) => {
  const minimoNumero = (await ultimoNumeroEmitido()) + 1;
  const sellos = await Promise.all(filas.map((f) => (f.soloMonto ? selloPara(f) : {})));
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
        tx.set(refs[i], { ...sellos[i], ...datos, factura: marca, createdAt: serverTimestamp() });
      }
    });
    return { id: facturaRef.id, numero };
  });
};

/** Le carga los kilos a una boleta que vino de Mi Reparto (solo monto). Usa el mismo id: no crea otra boleta. */
export const cargarKilos = async (id, datos) => {
  const sello = await selloPara(datos);
  await runTransaction(db, async (tx) => {
    const ref = doc(db, COLECCION, id);
    const snap = await tx.get(ref);
    if (snap.exists() && estaFacturada(snap.data())) throw new BoletaYaFacturadaError({ id, ...snap.data() });
    tx.set(ref, { ...(snap.data()?.ventaAMano ? {} : sello), ...datos, factura: null, updatedAt: serverTimestamp(), ...(snap.exists() ? {} : { createdAt: serverTimestamp() }) }, { merge: true });
    tx.set(doc(collection(db, ACTIVIDAD)), entradaActividad({ accion: 'boleta_creada', usuario: usuarioActual(), detalle: `Kilos cargados · ${datos.clienteNombre} · $ ${datos.total}`, refId: id }));
  });
};

/**
 * Anula una factura con nota de crédito, en una sola transacción: la marca como anulada (no se borra),
 * toma el próximo número de nota de crédito, libera sus boletas y deja constancia en el registro.
 */
export const anularFactura = async ({ factura, motivo }) => {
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
};

/** Factura cargada a mano (sin boleta): mismo contador y misma transacción, así nunca se repite un número. */
export const emitirFacturaManual = async (facturaBase) => {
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
};

/**
 * Corre un cambio sobre una boleta que ya existe, en una transacción: la vuelve a leer (por si alguien la facturó o
 * la cambió mientras tanto), valida con `validar`, aplica `cambios`, suelta el pedido si hace falta y deja constancia.
 */
const cambiarBoleta = async (id, { validar, cambios, borrar = false, soltarPedido = false, accion, detalle }) => {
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
    if (borrar) tx.delete(ref); else tx.update(ref, { ...(typeof cambios === 'function' ? cambios(actual) : cambios), updatedAt: serverTimestamp() });
    if (pedidoSnap?.exists() && pedidoSnap.data().boletaId === id) {
      tx.update(pedidoRef, { boletaId: deleteField(), boletaTotal: deleteField(), updatedAt: serverTimestamp() });
    }
    tx.set(doc(collection(db, ACTIVIDAD)), entradaActividad({ accion, usuario: usuarioActual(), detalle: detalle(actual), refId: id }));
  });
};

/** Edita cliente, renglones, kilos, precios y fecha de una boleta sin facturar. */
export const editarBoleta = async (id, datos) => {
  const sello = await selloPara(datos);
  return cambiarBoleta(id, {
    validar: motivoNoEditable,
    // Si pasa a otro cliente, pasa a su vendedor. Lo que salió en un reparto o se corrigió a mano queda como estaba.
    cambios: (antes) => ({ ...(antes.clienteId === datos.clienteId || antes.ventaAMano ? {} : { ...sello, ...(antes.canal === 'reparto' && (antes.pedidoId || antes.repartoId) ? { canal: 'reparto' } : {}) }),
      clienteId: datos.clienteId, clienteNombre: datos.clienteNombre, fecha: datos.fecha, renglones: datos.renglones, ajustes: datos.ajustes || [], subtotal: datos.subtotal ?? datos.total, aPagar: datos.aPagar ?? null, total: datos.total, editadaEn: new Date().toISOString(), editadaPor: usuarioActual() }),
    accion: 'boleta_editada',
    detalle: (antes) => `${antes.clienteNombre} · $ ${antes.total} → ${datos.clienteNombre} · $ ${datos.total}`,
  });
};

/** Corrige a mano de qué vendedor o canal es una venta. No toca el importe, así que también sirve si ya está facturada. */
export const corregirVenta = (id, { vendedorId, canal }) => cambiarBoleta(id, {
  validar: (b) => (b.anulada ? 'Está anulada: no suma en ninguna cuenta.' : canal !== undefined && !CANALES[canal] ? 'El canal es Reparto o Local.' : ''),
  cambios: { ventaAMano: true, ...(vendedorId !== undefined ? { vendedorId: vendedorId || null } : {}), ...(canal !== undefined ? { canal } : {}) },
  accion: 'boleta_venta_corregida',
  detalle: (b) => `${b.clienteNombre} · $ ${b.total}${canal ? ` · ${CANALES[canal]}` : ''}${vendedorId !== undefined ? ' · otro vendedor' : ''}`,
});

/** Anula una boleta: queda en la lista marcada, no suma a los totales y su pedido vuelve a estar disponible. */
export const anularBoleta = (id, motivo) => {
  const falta = errorMotivo(motivo);
  if (falta) return Promise.reject(new Error(falta));
  return cambiarBoleta(id, {
    validar: motivoNoAnulableBoleta, soltarPedido: true,
    cambios: { anulada: true, anuladaEn: new Date().toISOString(), anuladaPor: usuarioActual(), motivoAnulacion: String(motivo).trim() },
    accion: 'boleta_anulada',
    detalle: (b) => `${b.clienteNombre} · $ ${b.total} · motivo: ${String(motivo).trim()}`,
  });
};

/** Borra una boleta de verdad (una facturada no se borra), sin motivo y sin copia. Solo queda un renglón de quién y cuándo en el registro. */
export const borrarBoleta = (id) => {
  return cambiarBoleta(id, {
    validar: motivoNoBorrable, borrar: true, soltarPedido: true,
    accion: 'boleta_borrada',
    detalle: () => 'Boleta de venta borrada',
  });
};

/** Deja una línea en el registro (para lo que se guarda fuera de una transacción). */
export const registrarActividad = (accion, detalle, refId = null) => addDoc(collection(db, ACTIVIDAD),
  entradaActividad({ accion, usuario: auth.currentUser?.displayName || auth.currentUser?.email, detalle, refId }));
