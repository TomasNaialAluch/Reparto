// Pagos por transferencia que informan los clientes por WhatsApp. Colección `pagos_recibidos`.
//
// por_confirmar → confirmado | rechazado
// El bot solo crea pagos "por_confirmar" con su comprobante. Un administrador lo compara con el banco y
// lo confirma o lo rechaza acá. Confirmar un pago NO modifica ningún saldo por ahora.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';
import { auth, db, storage } from '../firebase/config';

const COLECCION = 'pagos_recibidos';

export const usePagosRecibidos = () => {
  const [pagos, setPagos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const q = query(collection(db, COLECCION), orderBy('creada', 'desc'), limit(300));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPagos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error al cargar pagos recibidos:', err);
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const porConfirmar = useMemo(() => pagos.filter((p) => p.estado === 'por_confirmar'), [pagos]);

  const cambiarEstado = useCallback(async (id, estado) => {
    const quien = auth.currentUser?.email || auth.currentUser?.displayName || 'administrador';
    await updateDoc(doc(db, COLECCION, id), {
      estado,
      revisadoPor: estado === 'por_confirmar' ? null : quien,
      revisadoEn: estado === 'por_confirmar' ? null : new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  }, []);

  const confirmar = useCallback((id) => cambiarEstado(id, 'confirmado'), [cambiarEstado]);
  const rechazar = useCallback((id) => cambiarEstado(id, 'rechazado'), [cambiarEstado]);
  const reabrir = useCallback((id) => cambiarEstado(id, 'por_confirmar'), [cambiarEstado]);

  /** Dirección para ver el comprobante guardado en Storage. */
  const urlComprobante = useCallback((ruta) => getDownloadURL(ref(storage, ruta)), []);

  return { pagos, porConfirmar, loading, error, confirmar, rechazar, reabrir, urlComprobante };
};
