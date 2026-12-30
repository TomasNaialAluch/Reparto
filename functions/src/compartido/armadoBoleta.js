// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Armado de una boleta de venta, paso a paso y sin pantalla: lo usa la página y lo va a poder usar el bot
// (un mensaje de WhatsApp con kilos → boleta). Cada función recibe los renglones y devuelve renglones nuevos.
// Renglón en armado: { productoId, kg: texto, precioKg: texto, deFicha: bool }  (textos tal como se escriben)
import { leerPrecio, precioKgDe, totalizar } from './datosFiscales.js';
import { leerTextoBoleta } from './textoBoleta.js';

const aTexto = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Renglón nuevo con el precio de la ficha del cliente, si lo tiene. */
export const renglonNuevo = (productoId, cliente, kg = '') => {
  const precio = cliente ? precioKgDe(cliente, productoId) : null;
  return { productoId, kg: kg === '' ? '' : aTexto(kg), precioKg: precio != null ? String(precio) : '', deFicha: precio != null };
};

export const tieneProducto = (renglones, productoId) => renglones.some((r) => r.productoId === productoId);

/** Agrega el producto (si ya está, no lo repite). */
export const agregarProducto = (renglones, productoId, cliente) => (tieneProducto(renglones, productoId)
  ? renglones : [...renglones, renglonNuevo(productoId, cliente)]);

export const quitarProducto = (renglones, productoId) => renglones.filter((r) => r.productoId !== productoId);

export const cambiarRenglon = (renglones, productoId, cambios) => renglones
  .map((r) => (r.productoId === productoId ? { ...r, ...cambios } : r));

/** Suma kilos leídos ({ productoId, kg }): si el producto ya está, se suman los kilos. */
export const sumarKilos = (renglones, nuevos, cliente) => nuevos.reduce((lista, { productoId, kg }) => {
  const ya = lista.find((r) => r.productoId === productoId);
  if (!ya) return [...lista, renglonNuevo(productoId, cliente, kg)];
  return cambiarRenglon(lista, productoId, { kg: aTexto((leerPrecio(ya.kg) || 0) + kg) });
}, renglones);

/** Al cambiar de cliente, los precios pasan a ser los de su ficha (los que no tiene quedan como estaban). */
export const aplicarPreciosDeFicha = (renglones, cliente) => renglones.map((r) => {
  const p = precioKgDe(cliente, r.productoId);
  return p != null ? { ...r, precioKg: String(p), deFicha: true } : { ...r, deFicha: false };
});

/** Kilos, precios, subtotales y total, con números. */
export const calcular = (renglones) => {
  const { renglones: lista, total } = totalizar(renglones.map((r) => ({
    productoId: r.productoId, kg: leerPrecio(r.kg) || 0, precioKg: leerPrecio(r.precioKg) || 0,
  })));
  return { renglones: lista, total, kg: lista.reduce((a, r) => a + r.kg, 0) };
};

/** Qué falta para poder guardar, en palabras simples ('' si está lista). */
export const faltaParaGuardar = (renglones, cliente, nombreDe = (id) => id) => {
  if (!cliente) return 'Primero elegí el cliente.';
  if (renglones.length === 0) return 'Sumá al menos un producto.';
  const sinKg = renglones.find((r) => !(leerPrecio(r.kg) > 0));
  if (sinKg) return `Faltan los kilos de ${nombreDe(sinKg.productoId)}.`;
  const sinPrecio = renglones.find((r) => !(leerPrecio(r.precioKg) > 0));
  if (sinPrecio) return `Falta el precio de ${nombreDe(sinPrecio.productoId)}. Escribilo para poder guardar.`;
  return '';
};

/** Renglones listos para `nuevaBoleta` ({ producto, productoId, kg, precioKg }). */
export const renglonesParaGuardar = (renglones, nombreDe = (id) => id) => renglones.map((r) => ({
  producto: nombreDe(r.productoId), productoId: r.productoId, kg: leerPrecio(r.kg), precioKg: leerPrecio(r.precioKg),
}));

/**
 * Precios de la boleta que la ficha del cliente no tiene (`nuevos`) o tiene distintos (`distintos`, con `antes`), para
 * ofrecer guardarlos. Sin ficha (Consumidor final sin crear) no hay dónde guardarlos.
 */
export const preciosParaFicha = (renglones, cliente) => {
  const nuevos = [];
  const distintos = [];
  if (!cliente || cliente.virtual) return { nuevos, distintos };
  renglones.forEach((r) => {
    const precioKg = leerPrecio(r.precioKg);
    if (!(precioKg > 0)) return;
    const antes = precioKgDe(cliente, r.productoId);
    if (antes == null) nuevos.push({ productoId: r.productoId, precioKg });
    else if (antes !== precioKg) distintos.push({ productoId: r.productoId, precioKg, antes });
  });
  return { nuevos, distintos };
};

/**
 * De un texto ("130 kg de carre, 12 kg de bondiola") a una boleta en armado, de una vez.
 * Devuelve los renglones que se entendieron sin dudas y los que hay que revisar (para que lo confirme una persona).
 */
export const boletaDesdeTexto = (texto, productos, cliente) => {
  const leidas = leerTextoBoleta(texto, productos);
  const seguras = leidas.filter((f) => f.listo).map((f) => ({ productoId: f.productoId, kg: f.kg }));
  return { renglones: sumarKilos([], seguras, cliente), aRevisar: leidas.filter((f) => !f.listo) };
};

/**
 * Los renglones de una boleta ya guardada, para volver a editarlos. Si el renglón no guardó el producto (boletas viejas),
 * se busca por el nombre; si tampoco aparece, queda afuera y se avisa con `perdidos`.
 */
export const renglonesDeBoleta = (boleta, productos = []) => {
  const renglones = [];
  const perdidos = [];
  (boleta?.renglones || []).forEach((r) => {
    const id = r.productoId || productos.find((p) => String(p.descripcion).trim().toLowerCase() === String(r.producto).trim().toLowerCase())?.id;
    if (!id) { perdidos.push(r.producto); return; }
    renglones.push({ productoId: id, kg: aTexto(Number(r.kg) || 0), precioKg: aTexto(Number(r.precioKg) || 0), deFicha: false });
  });
  return { renglones, perdidos };
};
