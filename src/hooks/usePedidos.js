// Pedidos para armar del día. Colección compartida `pedidos`: un documento por pedido (cliente),
// con renglones de texto libre, como en el cuaderno ("12 b pata", "2 M").
//
// Estados: pendiente → armado (se tachan todos los renglones) → entregado.
// `origen` queda en 'manual' y deja lugar para 'whatsapp' (Twilio) sin migrar nada.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import * as acciones from '../acciones/pedidos';

const COLECCION = 'pedidos';
// Lo que se guarda está en src/acciones/pedidos.js (lo usa también el asistente).
const {
  agregarRenglon, alternarRenglon, armarTodo, fijarKgRenglon, pesarRenglon, vincularBoleta, quitarRenglon, marcarEntregado, eliminarPedido, renombrarPedido,
} = acciones;

export const usePedidos = (fecha) => {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    const q = query(collection(db, COLECCION), where('fecha', '==', fecha));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error('Error al cargar pedidos:', err);
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [fecha]);

  const pedidos = useMemo(
    () => [...docs].sort((a, b) => String(a.creada || '').localeCompare(String(b.creada || ''))),
    [docs]
  );

  const crearPedido = useCallback((datos) => acciones.crearPedido(fecha, datos), [fecha]);

  return {
    pedidos, loading, error,
    crearPedido, agregarRenglon, alternarRenglon, armarTodo, fijarKgRenglon, pesarRenglon, vincularBoleta, quitarRenglon, marcarEntregado, eliminarPedido, renombrarPedido,
  };
};
