// De un pedido pesado a una boleta de venta, sin pantalla. Los kilos son los REALES que se pesaron;
// el producto se reconoce del texto del renglón ("130 kg de carre") con el mismo lector del bot.
import { aplicarPreciosDeFicha, calcular, renglonesParaGuardar, sumarKilos } from './armadoBoleta';
import { leerPrecio } from './datosFiscales';
import { kgDe, renglonesDe } from './avancePedido';
import { leerTextoBoleta } from './textoBoleta';

/**
 * Filas de la boleta: una por renglón con kilos. Cada fila: { renglonId, texto, productoId, candidatos, kg, precioKg, deFicha }.
 * `productoId` queda en null si no se reconoció el producto: la persona lo elige en la ventana.
 * `afuera` son los renglones sin kilos (no entran a la boleta).
 */
export const filasDeBoleta = (pedido, productos, cliente) => {
  const filas = [];
  const afuera = [];
  renglonesDe(pedido).forEach((r) => {
    if (!(kgDe(r) > 0)) { afuera.push(r.texto); return; }
    const leido = leerTextoBoleta(r.texto, productos)[0];
    filas.push({
      renglonId: r.id, texto: r.texto, productoId: leido?.productoId || null, candidatos: leido?.candidatos || [],
      kg: String(kgDe(r)).replace('.', ','), precioKg: '', deFicha: false,
    });
  });
  return { filas: aplicarPreciosDeFicha(filas, cliente), afuera };
};

/** Cambia el cliente: los precios pasan a ser los de la ficha del nuevo (los que ya escribió la persona se mantienen si la ficha no tiene). */
export const conCliente = (filas, cliente) => aplicarPreciosDeFicha(filas, cliente);

/** Une las filas que terminaron con el mismo producto (suma los kilos), conservando el precio. */
export const unirRepetidos = (filas) => {
  const lista = [];
  filas.forEach((f) => {
    const ya = lista.find((x) => f.productoId && x.productoId === f.productoId);
    if (!ya) { lista.push({ ...f }); return; }
    const suma = (leerPrecio(ya.kg) || 0) + (leerPrecio(f.kg) || 0);
    ya.kg = String(Math.round(suma * 100) / 100).replace('.', ',');
  });
  return lista;
};

/** Qué falta para crear: sin producto, o sin precio (esos se piden con el aviso del bot). */
export const faltaProducto = (filas) => filas.filter((f) => !f.productoId);
export const faltaPrecio = (filas) => filas.filter((f) => f.productoId && !(leerPrecio(f.precioKg) > 0));

export const totalDeFilas = (filas) => calcular(filas.filter((f) => f.productoId));

/** Renglones listos para `nuevaBoleta`. */
export const renglonesFinales = (filas, nombreDe) => renglonesParaGuardar(unirRepetidos(filas).filter((f) => f.productoId), nombreDe);

// (re-exportado para que quien arma la ventana use una sola fuente)
export { sumarKilos };
