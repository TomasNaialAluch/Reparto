// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Armado de una boleta de venta, paso a paso y sin pantalla: lo usa la página y lo va a poder usar el bot
// (un mensaje de WhatsApp con kilos → boleta). Cada función recibe los renglones y devuelve renglones nuevos.
// Un mismo producto puede estar en varios renglones (una pesada en cada uno), así que un renglón se nombra por su posición.
// Renglón en armado: { productoId, kg: texto, precioKg: texto, deFicha: bool, nombre?: texto }  (textos tal como se escriben)
// `nombre` es el que se escribió para esta boleta ("Pecho fresco" en vez de "Pechito"). Con `productoId: null` es un corte
// que no está en la lista: vive solo en esta boleta, con ese nombre.
import { leerPrecio, precioKgDe, totalizar } from './datosFiscales.js';
import { leerTextoBoleta } from './textoBoleta.js';
import { normalizarNombre } from './nombres.js';

const aTexto = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Renglón nuevo con el precio de la ficha del cliente, si lo tiene. */
export const renglonNuevo = (productoId, cliente, kg = '') => {
  const precio = cliente ? precioKgDe(cliente, productoId) : null;
  return { productoId, kg: kg === '' ? '' : aTexto(kg), precioKg: precio != null ? String(precio) : '', deFicha: precio != null };
};

/** El nombre con el que sale el renglón en la boleta: el escrito a mano o, si no, el de la lista. */
export const nombreVisible = (r, nombreDe = (id) => id) => String(r.nombre ?? '').trim() || (r.productoId ? nombreDe(r.productoId) : '');

/** Renglón de un corte que no está en la lista. Si ya está en la boleta, arranca con el precio que tiene ahí. */
const renglonLibre = (renglones, nombre, kg = '') => {
  const ya = renglones.findLast((r) => !r.productoId && normalizarNombre(r.nombre) === normalizarNombre(nombre) && leerPrecio(r.precioKg) > 0);
  return { ...renglonNuevo(null, null, kg), nombre: String(nombre).trim(), precioKg: ya?.precioKg || '' };
};

/** Agrega al final un corte que no está en la lista, con el nombre que se escribió. */
export const agregarLibre = (renglones, nombre) => [...renglones, renglonLibre(renglones, nombre)];

/** Otro renglón del producto. Si ya está en la boleta, arranca con el precio que tiene ahí; si no, con el de la ficha. */
const otroRenglon = (renglones, productoId, cliente, kg) => {
  const ya = renglones.findLast((r) => r.productoId === productoId && leerPrecio(r.precioKg) > 0);
  const nuevo = renglonNuevo(productoId, cliente, kg);
  return ya ? { ...nuevo, precioKg: ya.precioKg, deFicha: Boolean(ya.deFicha) } : nuevo;
};

/** Agrega un renglón del producto al final, aunque el producto ya esté. */
export const agregarProducto = (renglones, productoId, cliente) => [...renglones, otroRenglon(renglones, productoId, cliente)];

/** Otra pesada del mismo producto: un renglón sin kilos justo debajo del renglón `i`. */
export const repetirRenglon = (renglones, i) => [...renglones.slice(0, i + 1), { ...renglones[i], kg: '' }, ...renglones.slice(i + 1)];

export const quitarRenglon = (renglones, i) => renglones.filter((_, k) => k !== i);

export const cambiarRenglon = (renglones, i, cambios) => renglones.map((r, k) => (k === i ? { ...r, ...cambios } : r));

/** Suma lo leído ({ productoId, kg }, o { nombre, kg } si no está en la lista): cada pesada en su renglón. Primero completa los que estaban sin kilos. */
export const sumarKilos = (renglones, nuevos, cliente) => nuevos.reduce((lista, { productoId, kg, nombre }) => {
  if (!productoId) return [...lista, renglonLibre(lista, nombre, kg)];
  const vacio = lista.findIndex((r) => r.productoId === productoId && !String(r.kg ?? '').trim());
  return vacio >= 0 ? cambiarRenglon(lista, vacio, { kg: aTexto(kg) }) : [...lista, otroRenglon(lista, productoId, cliente, kg)];
}, renglones);

/** Nombre del renglón `i`: si hay más de uno con el mismo nombre, dice cuál es ("Pecho (2 de 3)"). */
export const nombreDeRenglon = (renglones, i, nombreDe = (id) => id) => {
  const nombre = nombreVisible(renglones[i], nombreDe) || 'corte sin nombre';
  const mismo = (r) => (nombreVisible(r, nombreDe) || 'corte sin nombre') === nombre;
  const iguales = renglones.filter(mismo).length;
  if (iguales < 2) return nombre;
  return `${nombre} (${renglones.slice(0, i + 1).filter(mismo).length} de ${iguales})`;
};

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
  if (renglones.some((r) => !nombreVisible(r, nombreDe))) return 'Hay un corte sin nombre. Escribilo para poder guardar.';
  const sinKg = renglones.findIndex((r) => !(leerPrecio(r.kg) > 0));
  if (sinKg >= 0) return `Faltan los kilos de ${nombreDeRenglon(renglones, sinKg, nombreDe)}.`;
  const sinPrecio = renglones.findIndex((r) => !(leerPrecio(r.precioKg) > 0));
  if (sinPrecio >= 0) return `Falta el precio de ${nombreDeRenglon(renglones, sinPrecio, nombreDe)}. Escribilo para poder guardar.`;
  return '';
};

/** Renglones listos para `nuevaBoleta` ({ producto, productoId, kg, precioKg }). */
export const renglonesParaGuardar = (renglones, nombreDe = (id) => id) => renglones.map((r) => ({
  producto: nombreVisible(r, nombreDe), productoId: r.productoId || null, kg: leerPrecio(r.kg), precioKg: leerPrecio(r.precioKg),
}));

/** Los precios escritos de cada producto, sin repetir: Map productoId → [precioKg]. */
export const preciosPorProducto = (renglones) => {
  const mapa = new Map();
  renglones.forEach((r) => {
    const precioKg = leerPrecio(r.precioKg);
    if (!r.productoId || !(precioKg > 0)) return;
    const lista = mapa.get(r.productoId) || [];
    if (!lista.includes(precioKg)) mapa.set(r.productoId, [...lista, precioKg]);
  });
  return mapa;
};

/**
 * Precios de la boleta que la ficha del cliente no tiene (`nuevos`) o tiene distintos (`distintos`, con `antes`), para
 * ofrecer guardarlos. Si un producto va con más de un precio queda en `varios` ({ precios, antes }): lo elige la persona. Sin ficha (Consumidor final sin crear) no hay dónde guardarlos.
 */
export const preciosParaFicha = (renglones, cliente) => {
  const nuevos = [];
  const distintos = [];
  const varios = [];
  if (!cliente || cliente.virtual) return { nuevos, distintos, varios };
  preciosPorProducto(renglones).forEach((precios, productoId) => {
    const antes = precioKgDe(cliente, productoId);
    const [precioKg] = precios;
    if (precios.length > 1) varios.push({ productoId, precios, antes });
    else if (antes == null) nuevos.push({ productoId, precioKg });
    else if (antes !== precioKg) distintos.push({ productoId, precioKg, antes });
  });
  return { nuevos, distintos, varios };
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
 * Los renglones de una boleta ya guardada, para volver a editarlos. Si el renglón no guardó el producto, se busca por el
 * nombre; si tampoco aparece, es un corte que no está en la lista. El nombre con el que se guardó no se cambia.
 */
export const renglonesDeBoleta = (boleta, productos = []) => {
  const igual = (p, r) => String(p.descripcion).trim().toLowerCase() === String(r.producto).trim().toLowerCase();
  return (boleta?.renglones || []).map((r) => {
    const producto = r.productoId ? productos.find((p) => p.id === r.productoId) : productos.find((p) => igual(p, r));
    return {
      productoId: r.productoId || producto?.id || null, kg: aTexto(Number(r.kg) || 0), precioKg: aTexto(Number(r.precioKg) || 0), deFicha: false,
      ...(producto && igual(producto, r) ? {} : { nombre: r.producto || '' }),
    };
  });
};
