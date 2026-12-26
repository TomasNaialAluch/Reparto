// Validar un reparto antes de facturarlo: arma, para cada pedido, las filas de su boleta (con TODOS los renglones,
// también los que todavía no tienen kilos) y dice qué le falta. Lógica pura, sin pantalla.
import { aplicarPreciosDeFicha } from './armadoBoleta';
import { kgDe, renglonesDe } from './avancePedido';
import { leerPrecio } from './datosFiscales';
import { leerTextoBoleta } from './textoBoleta';

/** Una fila por renglón del pedido: { renglonId, texto, productoId, candidatos, kg, precioKg, deFicha, afuera }. */
export const filasParaValidar = (pedido, productos, ficha) => aplicarPreciosDeFicha(
  renglonesDe(pedido).map((r) => {
    const leido = leerTextoBoleta(r.texto, productos)[0];
    return {
      renglonId: r.id, texto: r.texto, productoId: leido?.productoId || null, candidatos: leido?.candidatos || [],
      kg: kgDe(r) > 0 ? String(kgDe(r)).replace('.', ',') : '', precioKg: '', deFicha: false, afuera: false,
    };
  }),
  ficha
);

/** Las filas que entran a la boleta: no dejadas afuera. */
export const filasActivas = (filas) => filas.filter((f) => !f.afuera);

/** Estado del pedido para la lista: { clave: 'listo' | 'cliente' | 'corte' | 'kilos' | 'precio', texto }. */
export const estadoDePedido = (cliente, filas) => {
  if (!cliente) return { clave: 'cliente', texto: 'Revisar cliente' };
  const act = filasActivas(filas);
  if (act.some((f) => !f.productoId)) return { clave: 'corte', texto: 'Revisar corte' };
  if (act.length === 0 || act.some((f) => !(leerPrecio(f.kg) > 0))) return { clave: 'kilos', texto: 'Faltan kilos' };
  if (act.some((f) => !(leerPrecio(f.precioKg) > 0))) return { clave: 'precio', texto: 'Falta precio' };
  return { clave: 'listo', texto: 'Listo' };
};

/** Resumen del lote: cuántos están listos y cuántos faltan de cada tipo. */
export const resumenDeLote = (estados = []) => {
  const por = {};
  estados.forEach((e) => { por[e.clave] = (por[e.clave] || 0) + 1; });
  return { total: estados.length, listos: por.listo || 0, porClave: por, todoListo: estados.length > 0 && (por.listo || 0) === estados.length };
};
