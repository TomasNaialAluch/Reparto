// El recorrido de un reparto de Pedidos: una parada por pedido, con la dirección de ENTREGA de la ficha del cliente.
// Lógica pura. Se guarda en `pedidos_repartos/{id}.recorrido`:
//   { paradas: [{ id: pedidoId, clienteId, nombre, detalle, lat|null, lng|null }] (en orden), sinUbicar: n, armado: ISO }
// Las que no tienen el punto en el mapa van al final, con su dirección escrita si la hay.
import { ordenarParadas, tienePunto } from './mapaReparto';

const nombreCliente = (c) => String(c || '').split(' · ')[0];
// La ficha viene "aplanada" en las pantallas y con `contacto` adentro cuando se lee directo de la base.
const direccionDeEntrega = (f) => String(f?.direccion || f?.contacto?.direccion || f?.domicilioFiscal || f?.fiscal?.domicilioFiscal || '').trim();
const puntoDe = (f) => [f?.ubicacion, f?.contacto?.ubicacion].find(tienePunto) || null;

export const paradaDe = (pedido, ficha) => {
  const punto = puntoDe(ficha);
  return {
    id: pedido.id, clienteId: pedido.clienteId || ficha?.id || null, nombre: nombreCliente(pedido.cliente),
    detalle: direccionDeEntrega(ficha), lat: punto?.lat ?? null, lng: punto?.lng ?? null,
  };
};

/** Varios pedidos en la misma puerta son un solo punto del recorrido. */
export const puntosDistintos = (paradas) => {
  const grupos = new Map();
  paradas.filter(tienePunto).forEach((p) => {
    const clave = `${p.lat},${p.lng}`;
    if (!grupos.has(clave)) grupos.set(clave, { lat: p.lat, lng: p.lng, paradas: [] });
    grupos.get(clave).paradas.push(p);
  });
  return [...grupos.values()];
};

/** `ordenar(puntos)`: devuelve los puntos en el mejor orden (Google). Si no viene o falla, se ordena por distancia. */
export const armarRecorrido = async ({ pedidos, fichaDe, deposito, ordenar, ahora = new Date() }) => {
  const paradas = pedidos.map((p) => paradaDe(p, fichaDe(p)));
  const puntos = puntosDistintos(paradas);
  const conGoogle = ordenar && tienePunto(deposito) && puntos.length > 1 ? await ordenar(puntos).catch(() => null) : null;
  // Sin punto de salida cargado igual conviene un orden: se arranca desde la primera parada.
  const orden = conGoogle?.length === puntos.length ? conGoogle : ordenarParadas(tienePunto(deposito) ? deposito : puntos[0], puntos);
  const sin = paradas.filter((p) => !tienePunto(p));
  return { paradas: [...orden.flatMap((g) => g.paradas), ...sin], sinUbicar: sin.length, armado: ahora.toISOString() };
};

/** Las mismas filas, en el orden del recorrido; las que no están, al final. `idDe` dice a qué pedido corresponde cada una. */
export const enOrdenDelRecorrido = (filas, recorrido, idDe = (x) => x.id) => {
  const lugar = new Map((recorrido?.paradas || []).map((p, i) => [p.id, i]));
  return [...filas].sort((a, b) => (lugar.get(idDe(a)) ?? 1e6) - (lugar.get(idDe(b)) ?? 1e6));
};
