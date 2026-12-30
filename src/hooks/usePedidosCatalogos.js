// Datos que el bot de WhatsApp lee para contestar, y que se cargan desde Pedidos:
//   pedidos_precios      → un documento por corte (id = id del corte, así guardar es "pisar" el suyo)
//   pedidos_promociones  → una por documento, con fechas de vigencia
//   pedidos_faq          → preguntas frecuentes que la IA puede usar (y nada más que eso)
// Diseño: README-PEDIDOS-BOT.md, secciones 4, 4 bis y 4 ter.
import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  activarFaq, activarPromocion, guardarFaq, guardarPrecio, guardarPromocion, ocultarCorte, quitarFaq, quitarPrecio, quitarPromocion,
} from '../acciones/bot';

const useColeccion = (nombre) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, nombre),
      (snap) => {
        setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
        setError(null);
      },
      (err) => {
        console.error(`Error al cargar ${nombre}:`, err);
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [nombre]);

  return { items, loading, error };
};

/** { corte, precioKg, disponible, actualizado } — el id del documento es el id del corte. */
export const usePedidosPrecios = () => {
  const { items, loading, error } = useColeccion('pedidos_precios');

  /** Fecha de la última actualización (la más reciente de la lista), para mostrarla al cliente. */
  const actualizado = items.reduce((max, p) => (p.actualizado > max ? p.actualizado : max), '');

  return { precios: items, actualizado, loading, error, guardarPrecio, ocultarCorte, quitarPrecio };
};

/** { titulo, descripcion, desde, hasta, activa } — `desde`/`hasta` en YYYY-MM-DD, ambos opcionales. */
export const usePedidosPromociones = () => {
  const { items, loading, error } = useColeccion('pedidos_promociones');

  return { promociones: items, loading, error, guardarPromocion, quitarPromocion, activar: activarPromocion };
};

/** { tema, respuesta, activa }: lo único que la IA puede usar para contestar texto libre. */
export const usePedidosFaq = () => {
  const { items, loading, error } = useColeccion('pedidos_faq');

  return { faq: items, loading, error, guardarFaq, quitarFaq, activar: activarFaq };
};
