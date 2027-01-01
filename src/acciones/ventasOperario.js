// Ventas que carga el operario desde su celular. Él manda productos, kilos y cliente (sin precios y sin boleta); un gerente
// la revisa, pone los precios y recién ahí se hace la boleta. Cómo se guarda está en utils/ventasOperario.js.
import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '../firebase/config';
import { entradaActividad } from '../utils/anulacion';
import { faltaParaGuardar, preciosParaFicha } from '../utils/armadoBoleta';
import { nuevaBoleta } from '../utils/boletasVenta';
import { consumidorFinalDe, NOMBRE_CONSUMIDOR_FINAL } from '../utils/consumidorFinal';
import { getLocalDateString } from '../utils/date';
import { normalizarNombre } from '../utils/nombres';
import { renglonesFinales } from '../utils/pedidoABoleta';
import { generarIdPesada } from '../utils/pesadas';
import { faltaRevisar, huella, ORIGEN_OPERARIO } from '../utils/ventasOperario';
import { selloDeVenta } from '../utils/vendedores';
import { crearContacto, guardarPrecioKg } from './contactos';
import { leerDonde, leerUno } from './lecturas';

/** Los clientes para elegir, solo con el nombre: [{ id, nombre }]. Los arma el servidor para no bajar las fichas con precios. */
export const clientesParaVender = async () => (await httpsCallable(functions, 'operarioClientes')()).data.clientes;

export const nuevoIdVenta = () => doc(collection(db, 'pedidos')).id;

/**
 * Manda la venta a los gerentes. `id` se elige al empezarla: si se corta la señal y se manda de nuevo, no queda dos veces.
 * `items`: [{ texto, kg }] con kg en texto ("12,5"). `quien`: { por, nombre }.
 */
export const mandarVenta = async ({ id, cliente, clienteId = null, sinFicha = false, items, quien }) => {
  if (!String(cliente || '').trim()) throw new Error('Falta para quién es.');
  if (!items?.length) throw new Error('Falta la mercadería.');
  const ref = doc(db, 'pedidos', id);
  await runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) return;
    tx.set(ref, {
      fecha: getLocalDateString(), cliente: String(cliente).trim(), clienteId, ...(sinFicha ? { sinFicha: true } : {}),
      renglones: items.map(({ texto, kg }) => ({ id: generarIdPesada('lin'), texto, kg, hecha: true })),
      estado: 'armado', origen: ORIGEN_OPERARIO, notas: '',
      revision: { estado: 'pendiente', por: quien.por, nombre: quien.nombre || '', en: serverTimestamp(), enviado: items.map(({ texto, kg }) => ({ texto, kg })) },
      creada: new Date().toISOString(), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  });
};

const fichaConsumidorFinal = async () => consumidorFinalDe(await leerDonde('contactos', 'nombreNormalizado', normalizarNombre(NOMBRE_CONSUMIDOR_FINAL)));

/** La ficha del cliente de la venta, con sus precios. Un nombre anotado a mano va a Consumidor final. */
export const fichaDeVenta = async (venta) => (venta.clienteId && await leerUno('contactos', venta.clienteId)) || fichaConsumidorFinal();

/**
 * El gerente aprueba: se hace la boleta (sin facturar) y el pedido queda con lo corregido, todo junto o nada.
 * `venta`: como la vio el gerente. `filas`: las de la boleta (utils/pedidoABoleta.js). `destino`: 'local' (ya se la llevó) o
 * 'reparto', con `repartoId`. `guardarPrecios`: deja en la ficha del cliente los precios que no tenía.
 */
export const aprobarVenta = async ({ venta, cliente, filas, nombreDe, destino, repartoId = null, guardarPrecios = false }) => {
  const falta = faltaParaGuardar(filas, cliente, nombreDe);
  if (falta) throw new Error(falta);
  if (!['local', 'reparto'].includes(destino)) throw new Error('Falta decir si es venta local o para el reparto.');
  if (destino === 'reparto' && !repartoId) throw new Error('Falta elegir el reparto.');
  let ficha = cliente;
  if (!cliente.id) { // Consumidor final, la primera vez que se usa
    const existente = await fichaConsumidorFinal();
    ficha = existente.id ? existente : await crearContacto([], cliente.nombre, { proveedor: false, cliente: true });
  }
  const datos = { ...nuevaBoleta({ cliente: ficha, fecha: venta.fecha || getLocalDateString(), renglones: renglonesFinales(filas, nombreDe) }), pedidoId: venta.id };
  const quien = auth.currentUser?.displayName || auth.currentUser?.email || 'sin identificar';
  const refPedido = doc(db, 'pedidos', venta.id);
  const refBoleta = doc(collection(db, 'boletas_venta'));
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(refPedido);
    if (!snap.exists()) throw new Error('Esta venta ya no está: alguien la borró.');
    const actual = snap.data();
    if (actual.boletaId || !faltaRevisar(actual)) throw new Error('Esta venta ya la aprobó otro gerente.');
    if (huella(actual) !== huella(venta)) throw Object.assign(new Error('Cambiaron algo de esta venta recién. Volvé a mirarla antes de aprobar.'), { cambio: true });
    tx.set(refBoleta, { ...selloDeVenta({ cliente: ficha }), canal: destino, ...datos, createdAt: serverTimestamp() }); // el canal es el que eligió el gerente
    tx.update(refPedido, {
      // Un nombre anotado a mano se conserva en el pedido, aunque la boleta salga a Consumidor final.
      ...(cliente.id === actual.clienteId || (actual.sinFicha && consumidorFinalDe([cliente]) === cliente) ? {} : { cliente: ficha.nombre, clienteId: ficha.id, sinFicha: false }),
      renglones: filas.map((f) => ({ id: f.renglonId || generarIdPesada('lin'), texto: nombreDe(f.productoId), kg: String(f.kg).trim(), hecha: true })),
      estado: destino === 'local' ? 'entregado' : 'armado', repartoId: destino === 'local' ? null : repartoId,
      boletaId: refBoleta.id, boletaTotal: datos.total,
      revision: { ...actual.revision, estado: 'aprobada', aprobo: quien, aproboEn: serverTimestamp(), destino },
      updatedAt: serverTimestamp(),
    });
    tx.set(doc(collection(db, 'facturacion_actividad')), entradaActividad({
      accion: 'boleta_creada', usuario: quien, refId: refBoleta.id,
      detalle: `${datos.clienteNombre} · $ ${datos.total} · la cargó ${actual.revision.nombre || actual.revision.por}`,
    }));
  });
  let aviso = '';
  if (guardarPrecios && cliente.id) {
    try { await Promise.all(preciosParaFicha(filas, cliente).nuevos.map((p) => guardarPrecioKg(cliente.id, p.productoId, p.precioKg, nombreDe(p.productoId)))); } catch (e) {
      console.error(e);
      aviso = 'La boleta quedó hecha, pero los precios no se guardaron en la ficha del cliente.';
    }
  }
  return { boletaId: refBoleta.id, total: datos.total, aviso };
};
