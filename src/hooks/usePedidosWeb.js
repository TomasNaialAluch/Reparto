// Todo lo que entró por el chat de la web o por WhatsApp, de cualquier día, lo más nuevo primero.
import { useCallback, useMemo } from 'react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAvisos } from '../contexts/avisosContext';

export const usePedidosWeb = () => {
  // La escucha es una sola para toda la app (AvisosProvider).
  const { docs, loading, error, marcarVisto } = useAvisos();

  const ordenados = useMemo(
    () => [...docs].sort((a, b) => String(b.creada || '').localeCompare(String(a.creada || ''))),
    [docs]
  );
  // "Resuelto" es el mismo estado que "entregado" en Hoy: queda igual en las dos páginas.
  const pendientes = useMemo(() => ordenados.filter((p) => p.estado !== 'entregado'), [ordenados]);
  const resueltos = useMemo(() => ordenados.filter((p) => p.estado === 'entregado'), [ordenados]);

  const marcarResuelto = useCallback((id, resuelto) => updateDoc(doc(db, 'pedidos', id), {
    estado: resuelto ? 'entregado' : 'pendiente', updatedAt: serverTimestamp(),
  }), []);

  const eliminar = useCallback((id) => deleteDoc(doc(db, 'pedidos', id)), []);

  return { pendientes, resueltos, loading, error, marcarResuelto, eliminar, marcarVisto };
};
