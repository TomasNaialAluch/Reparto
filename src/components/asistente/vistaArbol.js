// Cómo se muestran los datos de una acción del árbol en la tarjeta: qué va en cada cajita. Sin pantalla, para poder probarlo.
import { formatCurrency } from '../../utils/money';
import { formatKg } from '../../utils/pesadas';

const vacio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const fecha = (v) => String(v).replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');

/** Un valor como se lee: "$ 1.500,00", "12,50 kg", "Sí", "30/12/2026". */
export const escribir = (c, v) => {
  if (vacio(v)) return '—';
  if (c.tipo === 'monto') return Number.isFinite(Number(v)) ? formatCurrency(Number(v)) : String(v);
  if (c.tipo === 'kg') return Number.isFinite(Number(String(v).replace(',', '.'))) ? formatKg(String(v).replace(',', '.')) : String(v);
  if (c.tipo === 'fecha') return fecha(v);
  if (c.tipo === 'si_no') return v ? 'Sí' : 'No';
  if (c.tipo === 'opcion') return v === 'plataFavor' ? 'saldo a favor' : String(v).replace(/_/g, ' ');
  if (c.tipo === 'varias') return Array.isArray(v) ? v.join(', ') : String(v);
  if (c.tipo === 'ref') return v.nombre;
  if (c.tipo === 'item') return v.texto;
  return String(v);
};

/** Una fila de una lista (un corte, un cliente): su nombre, sus cajitas y cuánto suma. */
const filaDeLista = (campos, fila) => {
  const [primero, ...resto] = campos.filter((c) => !vacio(fila[c.k]));
  const kg = Number(fila.kg);
  const precio = Number(fila.precioKg);
  const total = kg > 0 && precio > 0 ? Math.round(kg * precio * 100) / 100 : null;
  return {
    nombre: primero ? escribir(primero, fila[primero.k]) : '—', total,
    chips: resto.map((c) => ({ texto: c.k === 'precioKg' ? `${escribir(c, fila[c.k])} /kg` : escribir(c, fila[c.k]) })),
    monto: total ?? (Number.isFinite(Number(fila.monto)) ? Number(fila.monto) : null),
  };
};

/** { cajas: [{ etiqueta, valor, antes? }], listas: [{ nombre, filas, total }] } */
export const vistaAccion = (accion, datos, antes = {}) => {
  const cajas = [];
  const listas = [];
  accion.campos.forEach((c) => {
    const v = datos?.[c.k];
    if (v === undefined) return;
    if (c.tipo === 'lista') {
      if (!v.length) return;
      const filas = v.map((f) => filaDeLista(c.campos, f));
      const suma = filas.reduce((s, f) => s + (f.monto || 0), 0);
      // En un saldo se mezclan cosas que suman y que restan: ahí un total confundiría.
      listas.push({ nombre: c.nombre, filas, total: suma > 0 && !c.campos.some((x) => x.k === 'seccion') ? Math.round(suma * 100) / 100 : null });
      return;
    }
    const valor = escribir(c, v);
    const previo = Object.hasOwn(antes || {}, c.k) ? escribir(c.tipo === 'ref' ? { tipo: 'texto' } : c, antes[c.k]) : undefined;
    cajas.push({ etiqueta: c.nombre, valor, ...(previo !== undefined && previo !== valor ? { antes: previo } : {}) });
  });
  return { cajas, listas };
};

/** La tarjeta todavía espera a la persona. */
export const abierta = (estado) => estado === 'pendiente' || estado === 'trabajando' || estado === 'error';

/** ¿`nueva` es la misma tarjeta que `vieja`, corregida? Una boleta nueva, o la misma acción del árbol sobre lo mismo. */
const reemplaza = (nueva, vieja) => (vieja.kind === 'boleta_nueva' && nueva.kind === 'boleta_nueva')
  || (vieja.kind === 'arbol' && nueva.kind === 'arbol' && nueva.accion === vieja.accion && nueva.resumen === vieja.resumen);

/** Los mensajes con las tarjetas sin confirmar que `nuevas` corrige ya canceladas: así no se confirma la vieja por error. */
export const soltarReemplazadas = (mensajes, nuevas) => mensajes.map((m) => ({
  ...m,
  acciones: (m.acciones || []).map((a) => (['pendiente', 'error'].includes(a.estado) && nuevas.some((n) => reemplaza(n, a)) ? { ...a, estado: 'cancelada' } : a)),
}));
