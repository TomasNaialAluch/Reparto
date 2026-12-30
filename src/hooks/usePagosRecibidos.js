// Pagos por transferencia que informan los clientes por WhatsApp. Colección `pagos_recibidos`.
//
// por_confirmar → confirmado | rechazado
// El bot solo crea pagos "por_confirmar" con su comprobante. Un administrador lo compara con el banco y
// lo confirma o lo rechaza acá. Confirmar un pago NO modifica ningún saldo por ahora.
import { useCallback, useEffect, useState } from 'react';
import { collection, getCountFromServer, limit, onSnapshot, query, where } from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';
import { db, storage } from '../firebase/config';
import { cambiarEstadoPago } from '../acciones/mensajes';

export const COLECCION_PAGOS = 'pagos_recibidos';
const COLECCION = COLECCION_PAGOS;
// Cuántos pagos por confirmar se tienen a mano a la vez; el total real se cuenta aparte.
export const MAX_POR_CONFIRMAR = 300;

const confirmar = (id) => cambiarEstadoPago(id, 'confirmado');
const rechazar = (id) => cambiarEstadoPago(id, 'rechazado');
const reabrir = (id) => cambiarEstadoPago(id, 'por_confirmar');

export const usePagosRecibidos = () => {
  const [pendientes, setPendientes] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Solo lo que falta confirmar, de cualquier fecha: ningún pago pendiente se pierde por viejo.
  // Los confirmados y rechazados son historial: se piden de a lotes cuando se abren (useHistorialPaginado).
  useEffect(() => {
    const abiertos = query(collection(db, COLECCION), where('estado', '==', 'por_confirmar'));
    const unsub = onSnapshot(
      query(abiertos, limit(MAX_POR_CONFIRMAR)),
      (snap) => {
        const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        lista.sort((a, b) => String(b.creada || '').localeCompare(String(a.creada || '')));
        setPendientes(lista);
        setLoading(false);
        setError(null);
        if (snap.size < MAX_POR_CONFIRMAR) setTotal(snap.size);
        else getCountFromServer(abiertos).then((c) => setTotal(c.data().count)).catch(() => setTotal(snap.size));
      },
      (err) => {
        console.error('Error al cargar pagos recibidos:', err);
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const porConfirmar = pendientes;
  const totalPorConfirmar = Math.max(total, pendientes.length);

  /** Dirección para ver el comprobante guardado en Storage. */
  const urlComprobante = useCallback((ruta) => getDownloadURL(ref(storage, ruta)), []);

  return { porConfirmar, totalPorConfirmar, loading, error, confirmar, rechazar, reabrir, urlComprobante };
};
