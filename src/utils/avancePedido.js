// Cuánto se avanzó en preparar y pesar un pedido. Lógica pura (la usan la tabla, el panel y "Pasar a boleta").
import { leerPrecio } from './datosFiscales';

const esAviso = (r) => String(r?.texto || '').startsWith('⚠');

/** Los renglones reales del pedido (sin los avisos del bot que empiezan con ⚠). */
export const renglonesDe = (pedido) => (pedido?.renglones || []).filter((r) => !esAviso(r));

/** Kilos cargados en un renglón (texto libre "128,4"), o 0. */
export const kgDe = (r) => leerPrecio(r?.kg) || 0;

/** { hechos, total, kg, pct, pesados }: renglones listos, total, kilos pesados y porcentaje. */
export const avance = (pedido) => {
  const rs = renglonesDe(pedido);
  const hechos = rs.filter((r) => r.hecha).length;
  const pesados = rs.filter((r) => kgDe(r) > 0).length;
  const kg = Math.round(rs.reduce((s, r) => s + kgDe(r), 0) * 100) / 100;
  return { hechos, total: rs.length, pesados, kg, pct: rs.length ? Math.round((hechos / rs.length) * 100) : 0 };
};

/** Se puede pasar a boleta con que haya al menos un renglón con kilos (si falta un corte, se factura igual con lo que hay). */
export const sePuedePasarABoleta = (pedido) => !pedido?.boletaId && renglonesDe(pedido).some((r) => kgDe(r) > 0);

/** Los renglones sin kilos, para avisar qué quedaría afuera de la boleta. */
export const sinKilos = (pedido) => renglonesDe(pedido).filter((r) => !(kgDe(r) > 0));

/** Estado visible: por preparar / preparando / armado / con boleta / entregado. */
export const etapaDe = (pedido) => {
  if (pedido?.boletaId) return { clave: 'boleta', texto: 'Con boleta' };
  if (pedido?.estado === 'entregado') return { clave: 'entregado', texto: 'Entregado' };
  const a = avance(pedido);
  if (a.total > 0 && a.hechos === a.total) return { clave: 'armado', texto: 'Armado · listo para boleta' };
  if (a.hechos > 0 || a.pesados > 0) return { clave: 'preparando', texto: 'Preparando' };
  return { clave: 'pendiente', texto: 'Por preparar' };
};
