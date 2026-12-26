// Repartos de un día en Pedidos (colección `pedidos_repartos`): Reparto 1, 2, 3… con descripción opcional.
// Cada pedido guarda `repartoId`. Al borrar un reparto, sus pedidos quedan sin reparto.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { proximoNumero } from '../utils/repartosPedidos';

const COLECCION = 'pedidos_repartos';

export const useRepartosPedidos = (fecha) => {
  const [docs, setDocs] = useState([]);
  useEffect(() => onSnapshot(query(collection(db, COLECCION), where('fecha', '==', fecha)),
    (snap) => setDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (e) => console.error('Error al cargar los repartos del día:', e)), [fecha]);
  const repartos = useMemo(() => [...docs].sort((a, b) => (a.numero || 0) - (b.numero || 0)), [docs]);

  const crearReparto = useCallback(async (descripcion = '') => {
    const ref = await addDoc(collection(db, COLECCION), {
      fecha, numero: proximoNumero(repartos), descripcion: String(descripcion || '').trim(), createdAt: serverTimestamp(),
    });
    return ref.id;
  }, [fecha, repartos]);

  const cambiarDescripcion = useCallback((id, descripcion) => updateDoc(doc(db, COLECCION, id), { descripcion: String(descripcion || '').trim() }), []);

  /** Borra el reparto y suelta sus pedidos (los que se le pasan en `pedidosIds`). */
  const borrarReparto = useCallback(async (id, pedidosIds = []) => {
    const lote = writeBatch(db);
    pedidosIds.forEach((pid) => lote.update(doc(db, 'pedidos', pid), { repartoId: null, updatedAt: serverTimestamp() }));
    lote.delete(doc(db, COLECCION, id));
    await lote.commit();
  }, []);

  /** Anota que la lista de Mi Reparto de este reparto ya se armó (para no armarla dos veces). */
  const marcarListaArmada = useCallback((id, listaId) => updateDoc(doc(db, COLECCION, id), { listaMiRepartoId: listaId }), []);

  return { repartos, crearReparto, cambiarDescripcion, borrarReparto, marcarListaArmada };
};

/** Asigna varios pedidos a un reparto (o los suelta con null) en un solo paso. */
export const asignarPedidosAReparto = async (pedidosIds, repartoId) => {
  const lote = writeBatch(db);
  pedidosIds.forEach((pid) => lote.update(doc(db, 'pedidos', pid), { repartoId: repartoId || null, updatedAt: serverTimestamp() }));
  await lote.commit();
};
