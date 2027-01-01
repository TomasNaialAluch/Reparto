// Entregas y cobros que informa el chofer, su ubicación, y pasar esos cobros a la lista de Mi Reparto.
// Cómo se guarda cada cosa: src/utils/entregas.js (entregas y cobros) y src/utils/ubicacionChofer.js (posición).
import { arrayUnion, doc, runTransaction, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { aplicarCobrosALista, armarAnulacion } from '../utils/entregas';

/** Solo toca `entrega` y `cobros` del pedido (las reglas de la base no le dejan más al chofer). */
export const informarEntrega = (pedidoId, estado, por, nota = '') => updateDoc(doc(db, 'pedidos', pedidoId), {
  entrega: { estado, hora: new Date().toISOString(), por, ...(nota ? { nota: String(nota).slice(0, 200) } : {}) },
  updatedAt: serverTimestamp(),
});

/**
 * Por dónde va con ese cliente: 'cerca' (lo anota sola la app), 'llego' o 'descargo' (los toca el chofer, si quiere).
 * Queda la hora de cada uno en `visita`. Es un aviso para el gerente: no cambia la entrega.
 */
export const informarVisita = (pedidoId, paso, por) => updateDoc(doc(db, 'pedidos', pedidoId), {
  [`visita.${paso}`]: new Date().toISOString(), 'visita.por': por, updatedAt: serverTimestamp(),
});

// Sin señal, el cambio se ve en la pantalla al instante y sale solo cuando vuelve, mientras no se cierre la página.
// Por eso no hay que esperar la respuesta para seguir: quien llama solo atiende el error.

/** Suma un cobro ya armado (armarCobro) a los anteriores, nunca los pisa. */
export const informarCobro = (pedidoId, cobro) => updateDoc(doc(db, 'pedidos', pedidoId), { cobros: arrayUnion(cobro), updatedAt: serverTimestamp() });

/** Corrige un cobro mal anotado: queda el original y su anulación. */
export const anularCobro = (pedidoId, cobro, por) => informarCobro(pedidoId, armarAnulacion(cobro, { por }));

/** Pasa a la lista de Mi Reparto lo que informó el chofer. Se relee la lista: si alguien la cambió recién, no se pisa. */
export const pasarCobrosALista = async (listaId, pedidos) => {
  const ref = doc(db, 'repartos', listaId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Esa lista de Mi Reparto ya no existe.');
    tx.update(ref, { clientes: aplicarCobrosALista(snap.data().clientes, pedidos), updatedAt: new Date().toISOString() });
  });
};

/** La posición de la camioneta: un documento por reparto con la última. La manda sola la pantalla del chofer. */
export const guardarPosicion = (repartoId, posicion) => setDoc(doc(db, 'chofer_ubicaciones', repartoId), { ...posicion, ts: serverTimestamp() });
export const cortarPosicion = (repartoId) => updateDoc(doc(db, 'chofer_ubicaciones', repartoId), { activo: false, ts: serverTimestamp() });
