// Lo que entró por el chat de la web o por WhatsApp y sigue sin resolver, lo más nuevo primero.
// Lo ya resuelto NO se baja con esto: es un historial que puede ser enorme y se pide de a poco
// (useHistorialPaginado) recién cuando alguien lo abre.
import { useCallback, useMemo } from 'react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAvisos } from '../contexts/avisosContext';

export const usePedidosWeb = () => {
  // La escucha es una sola para toda la app (AvisosProvider).
  const { docs, ultimoDelBot, loading, error, marcarVisto } = useAvisos();

  const pendientes = useMemo(
    () => docs
      .filter((p) => p.estado !== 'entregado')
      .sort((a, b) => String(b.creada || '').localeCompare(String(a.creada || ''))),
    [docs]
  );

  // "Resuelto" es el mismo estado que "entregado" en Hoy: queda igual en las dos páginas.
  const marcarResuelto = useCallback((id, resuelto) => updateDoc(doc(db, 'pedidos', id), {
    estado: resuelto ? 'entregado' : 'pendiente', updatedAt: serverTimestamp(),
  }), []);

  const eliminar = useCallback((id) => deleteDoc(doc(db, 'pedidos', id)), []);

  return { pendientes, ultimoDelBot, loading, error, marcarResuelto, eliminar, marcarVisto };
};
