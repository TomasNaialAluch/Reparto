// Registro de mensajes de WhatsApp (enviados y recibidos). Colección `pedidos_mensajes`.
//
// saliente: programado → enviado → entregado → leido  (o fallido)
// entrante: nuevo → procesado (se pasó a pedido) | descartado
//
// Hoy los entrantes se cargan a mano para probar; cuando se conecte el proveedor,
// un webhook los escribe acá con `origen: 'whatsapp'` y la pantalla no cambia.
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc, collection, doc, getCountFromServer, limit, onSnapshot, query, serverTimestamp, updateDoc,
  where, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { getLocalDateString } from '../utils/date';

const COLECCION = 'pedidos_mensajes';
// Cuántas respuestas sin revisar se tienen a mano a la vez. Si hay más, se muestran estas y el resto
// aparece solo a medida que se resuelven (el total real se cuenta aparte, sin bajar los mensajes).
export const MAX_NUEVOS = 300;

export const usePedidosMensajes = () => {
  const [nuevos, setNuevos] = useState([]);
  const [totalNuevos, setTotalNuevos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Solo las respuestas sin revisar ("nuevo"): lo ya revisado es historial y se pide de a poco
  // (useHistorialPaginado) cuando se abre. Los mensajes que salen al cliente no se bajan acá.
  useEffect(() => {
    const sinRevisar = query(collection(db, COLECCION), where('estado', '==', 'nuevo'));
    const unsub = onSnapshot(
      query(sinRevisar, limit(MAX_NUEVOS)),
      (snap) => {
        const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        // Las más viejas primero: se atienden en el orden en que llegaron.
        lista.sort((a, b) => String(a.creada || '').localeCompare(String(b.creada || '')));
        setNuevos(lista);
        setLoading(false);
        setError(null);
        // El total real se cuenta en el servidor, sin traer los mensajes.
        if (snap.size < MAX_NUEVOS) setTotalNuevos(snap.size);
        else getCountFromServer(sinRevisar).then((c) => setTotalNuevos(c.data().count)).catch(() => setTotalNuevos(snap.size));
      },
      (err) => {
        console.error('Error al cargar mensajes de pedidos:', err);
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const entrantesNuevos = useMemo(() => nuevos.filter((m) => m.direccion === 'entrante'), [nuevos]);

  const registrarMensaje = useCallback(async ({
    clienteId = null, cliente, direccion, texto, estado, origen = 'manual',
  }) => {
    const ref = await addDoc(collection(db, COLECCION), {
      clienteId,
      cliente: String(cliente || '').trim(),
      fecha: getLocalDateString(),
      direccion,
      texto: String(texto || '').trim(),
      estado,
      origen,
      pedidoId: null,
      creada: new Date().toISOString(),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  }, []);

  const marcarProcesado = useCallback(async (mensajeId, pedidoId) => {
    await updateDoc(doc(db, COLECCION, mensajeId), { estado: 'procesado', pedidoId, updatedAt: serverTimestamp() });
  }, []);

  const descartar = useCallback(async (mensajeId) => {
    await updateDoc(doc(db, COLECCION, mensajeId), { estado: 'descartado', updatedAt: serverTimestamp() });
  }, []);

  /** Descarta muchas de una vez (de a 400, el límite de un lote de Firestore es 500). */
  const descartarVarios = useCallback(async (ids) => {
    for (let i = 0; i < ids.length; i += 400) {
      const lote = writeBatch(db);
      ids.slice(i, i + 400).forEach((id) => lote.update(doc(db, COLECCION, id), { estado: 'descartado', updatedAt: serverTimestamp() }));
      await lote.commit();
    }
  }, []);

  return {
    entrantesNuevos, totalNuevos: Math.max(totalNuevos, entrantesNuevos.length), loading, error,
    registrarMensaje, marcarProcesado, descartar, descartarVarios,
  };
};
