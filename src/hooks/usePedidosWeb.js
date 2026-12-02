// Todo lo que entró por el chat de la web o por WhatsApp, de cualquier día, lo más nuevo primero.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, updateDoc, where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { ORIGENES_CHAT } from '../utils/pedidosWeb';

export const usePedidosWeb = () => {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'pedidos'), where('origen', 'in', ORIGENES_CHAT));
    return onSnapshot(
      q,
      (snap) => {
        setDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error al cargar lo que entró por el chat:', err);
        setError(err.message);
        setLoading(false);
      }
    );
  }, []);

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

  return { pendientes, resueltos, loading, error, marcarResuelto, eliminar };
};
