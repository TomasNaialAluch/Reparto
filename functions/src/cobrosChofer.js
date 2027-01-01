// Lo que cobra el chofer pasa solo a la lista de Mi Reparto de ese reparto: quién pagó, cuánto y cómo.
// Es la misma cuenta que el botón "Pasar a Mi Reparto" de Entregas y cobros, que queda por si la lista se arma después.
// No toca las filas con un pago cargado a mano (ver aplicarCobrosALista).
import { onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { db } from './datos.js';
import { aplicarCobrosALista } from './compartido/entregas.js';

const firma = (cobros) => (cobros || []).map((c) => c.id).join('|');
export const cambiaronCobros = (antes, despues) => !!despues?.repartoId && firma(antes?.cobros) !== firma(despues.cobros);

export const pasarCobros = async (pedidoId, repartoId, base = db) => {
  const listas = await base.collection('repartos').where('repartoPedidosId', '==', repartoId).limit(1).get();
  if (listas.empty) return false;
  return base.runTransaction(async (tx) => {
    // Se relee el pedido: si los avisos llegan desordenados, vale lo último que hay.
    const [lista, pedido] = await Promise.all([tx.get(listas.docs[0].ref), tx.get(base.collection('pedidos').doc(pedidoId))]);
    if (!lista.exists || !pedido.exists) return false;
    const filas = lista.data().clientes || [];
    const nuevas = aplicarCobrosALista(filas, [{ id: pedidoId, ...pedido.data() }]);
    if (nuevas.every((c, i) => c === filas[i])) return false;
    tx.update(lista.ref, { clientes: nuevas, updatedAt: new Date().toISOString() });
    return true;
  });
};

export const cobrosALista = onDocumentUpdated({ document: 'pedidos/{id}', maxInstances: 5, retry: true }, async (evento) => {
  const [antes, despues] = [evento.data?.before.data(), evento.data?.after.data()];
  if (cambiaronCobros(antes, despues)) await pasarCobros(evento.params.id, despues.repartoId);
});
