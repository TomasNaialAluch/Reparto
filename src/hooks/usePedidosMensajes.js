// Registro de mensajes de WhatsApp (enviados y recibidos). Colección `pedidos_mensajes`.
//
// saliente: programado → enviado → entregado → leido  (o fallido)
// entrante: nuevo → procesado (se pasó a pedido) | descartado
//
// Hoy los entrantes se cargan a mano para probar; cuando se conecte el proveedor,
// un webhook los escribe acá con `origen: 'whatsapp'` y la pantalla no cambia.
import { useEffect, useMemo, useState } from 'react';
import { collection, getCountFromServer, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { descartar, descartarVarios, marcarProcesado, registrarMensaje } from '../acciones/mensajes';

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

  return {
    entrantesNuevos, totalNuevos: Math.max(totalNuevos, entrantesNuevos.length), loading, error,
    registrarMensaje, marcarProcesado, descartar, descartarVarios,
  };
};
