// Mi Reparto (`repartos`): cada documento es la lista de clientes de un día, con lo que se les cobró.
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { paradaDe } from '../utils/recorridoReparto';
import { nombreReparto } from '../utils/repartosPedidos';

const COLECCION = 'repartos';

export const agregarReparto = async (repartoCompleto) => {
  if (!repartoCompleto.clientes || repartoCompleto.clientes.length === 0) {
    throw new Error('El reparto debe tener al menos un cliente');
  }
  if (!repartoCompleto.date) throw new Error('La fecha del reparto es requerida');
  // Guardar TODO el reparto como un solo documento
  const ref = await addDoc(collection(db, COLECCION), {
    date: repartoCompleto.date,
    clientes: repartoCompleto.clientes,
    total: repartoCompleto.total || 0,
    cantidad: repartoCompleto.cantidad || repartoCompleto.clientes.length,
    // Si el reparto se armó desde Pedidos, guarda su nombre y de dónde vino.
    ...(repartoCompleto.nombre ? { nombre: repartoCompleto.nombre, origen: repartoCompleto.origen, repartoPedidosId: repartoCompleto.repartoPedidosId } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

/** Una fila nueva de la lista, sin cobrar. */
export const clienteNuevo = ({ clientName, billAmount, address = '' }) => ({
  id: `temp_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
  clientName: String(clientName).trim(),
  billAmount: Number(billAmount),
  paymentStatus: 'pending',
  paymentAmount: 0,
  address,
});

/** Cómo queda el cobro de una fila: todo, una parte o nada. */
export const conCobro = (fila, cobrado) => {
  const total = Number(fila.billAmount) || 0;
  const monto = Math.min(Math.max(Number(cobrado) || 0, 0), total);
  return { ...fila, paymentAmount: monto, paymentStatus: monto >= total ? 'paid' : monto > 0 ? 'partial' : 'pending' };
};

/** Cambia un monto. Si estaba pagado entero, sigue pagado entero. */
export const conMonto = (fila, monto) => ({
  ...fila, billAmount: Number(monto), ...(fila.paymentStatus === 'paid' ? { paymentAmount: Number(monto) } : {}),
});

/** Guarda la lista (y la fecha, si viene) recalculando el total y la cantidad. Devuelve lo que se guardó. */
export const guardarLista = async (id, { clientes, ...resto }) => {
  const datos = {
    ...resto, clientes,
    total: clientes.reduce((s, c) => s + (c.billAmount || 0), 0),
    cantidad: clientes.length,
  };
  await updateDoc(doc(db, COLECCION, id), { ...datos, updatedAt: serverTimestamp() });
  return datos;
};

export const eliminarReparto = (id) => deleteDoc(doc(db, COLECCION, id));

const nombreCliente = (c) => String(c || '').split(' · ')[0];

/** Filas de Mi Reparto a partir de los pedidos que ya tienen boleta. `fichaDe(pedido)` da la ficha del cliente (para la dirección de entrega). */
export const clientesDeLista = (pedidos, fichaDe) => pedidos.filter((p) => p.boletaId).map((p) => ({
  id: p.id, clientName: nombreCliente(p.cliente), billAmount: Number(p.boletaTotal) || 0,
  paymentStatus: 'pending', paymentAmount: 0,
  address: paradaDe(p, fichaDe?.(p)).detalle, boletaId: p.boletaId, pedidoId: p.id,
}));

/** Guarda la lista de un reparto de Pedidos como un reparto nuevo de Mi Reparto. Devuelve su id. */
export const armarListaMiReparto = async ({ reparto, fecha, clientes }) => {
  if (!clientes.length) throw new Error('No hay boletas para armar la lista');
  const total = clientes.reduce((s, c) => s + c.billAmount, 0);
  return agregarReparto({ date: fecha, clientes, total, cantidad: clientes.length, nombre: nombreReparto(reparto), origen: 'pedidos', repartoPedidosId: reparto.id });
};
