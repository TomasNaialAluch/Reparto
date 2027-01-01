// El último precio por kg que se le cobró a un cliente por un corte, mirando sus boletas (las anuladas no cuentan).
// Se usa cuando la ficha no tiene precio: a Consumidor final, por ejemplo, nunca se le guardan.
import { normalizarNombre } from './compartido/nombres.js';

const MAX_BOLETAS = 60; // las más nuevas de ese cliente

const orden = (b) => `${String(b.fecha || '').slice(0, 10)}|${String(b.createdAt?.toMillis?.() ?? 0).padStart(15, '0')}`;

/** Las boletas vigentes del cliente, de la más nueva a la más vieja. Si no se pueden leer, ninguna: el precio se pregunta. */
export const boletasRecientes = async (db, clienteId) => {
  if (!clienteId) return [];
  try {
    const snap = await db.collection('boletas_venta').where('clienteId', '==', clienteId).orderBy('fecha', 'desc').limit(MAX_BOLETAS).get();
    return snap.docs.map((d) => d.data()).filter((b) => !b.anulada).sort((a, b) => orden(b).localeCompare(orden(a)));
  } catch (e) {
    console.warn('No pude leer las últimas boletas del cliente', e?.message);
    return [];
  }
};

/** { precioKg, fecha } de la boleta más nueva que lleva ese corte, o null. */
export const ultimoCobrado = (boletas, corte) => {
  const nombre = normalizarNombre(corte.nombre);
  for (const b of boletas) {
    const r = (b.renglones || []).find((x) => Number(x.precioKg) > 0 && (x.productoId ? x.productoId === corte.id : normalizarNombre(x.producto) === nombre));
    if (r) return { precioKg: Number(r.precioKg), fecha: String(b.fecha || '').slice(0, 10) };
  }
  return null;
};
