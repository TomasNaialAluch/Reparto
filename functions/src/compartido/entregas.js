// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Entregas y cobros que informa el chofer. Lógica pura (la usan la pantalla del chofer, la del gerente y las pruebas).
//
// Cómo se guarda (en el mismo documento del pedido, `pedidos/{id}`):
//   entrega: { estado: 'entregado' | 'no-entregado', hora: ISO, por: mail, nota?: texto }
//   cobros:  [{ id, monto, medio: 'efectivo' | 'transferencia', hora: ISO, por: mail }]   (se van sumando, nunca se pisan)
// El chofer solo puede tocar esos dos campos (lo exigen las reglas de la base).
import { leerPrecio } from './datosFiscales.js';

export const MEDIOS = ['efectivo', 'transferencia'];
export const NOMBRE_MEDIO = { efectivo: 'Efectivo', transferencia: 'Transferencia' };

const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Lo que hay que cobrar por el pedido: el total de su boleta (si todavía no hay boleta, 0). */
export const aCobrarDe = (pedido) => redondear(pedido?.boletaTotal);

/** Lo cobrado hasta ahora, en total o por medio. */
export const cobradoDe = (pedido, medio) => redondear((pedido?.cobros || [])
  .filter((c) => !medio || c.medio === medio)
  .reduce((s, c) => s + (Number(c.monto) || 0), 0));

export const faltaCobrar = (pedido) => Math.max(0, redondear(aCobrarDe(pedido) - cobradoDe(pedido)));

/** 'por-entregar' | 'entregado' | 'no-entregado' */
export const estadoEntrega = (pedido) => pedido?.entrega?.estado || 'por-entregar';

/** 'sin-boleta' | 'sin-cobrar' | 'parcial' | 'cobrado' */
export const estadoCobro = (pedido) => {
  const total = aCobrarDe(pedido);
  const cobrado = cobradoDe(pedido);
  if (!total && !cobrado) return 'sin-boleta';
  if (cobrado <= 0) return 'sin-cobrar';
  return cobrado + 0.005 >= total ? 'cobrado' : 'parcial';
};

/** Un cobro listo para guardar, o lanza un error con el motivo (para mostrárselo al chofer). */
export const armarCobro = ({ monto, medio, por, ahora = new Date() }) => {
  const valor = redondear(leerPrecio(monto));
  if (!(valor > 0)) throw new Error('Poné cuánto te pagaron.');
  if (!MEDIOS.includes(medio)) throw new Error('Elegí si fue efectivo o transferencia.');
  return { id: `c${ahora.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`, monto: valor, medio, hora: ahora.toISOString(), por: por || '' };
};

/** Totales de un reparto para la cabecera: cuántos entregó, cuánto cobró y qué debe traer. */
export const resumenReparto = (pedidos = []) => {
  const r = { total: pedidos.length, entregados: 0, noEntregados: 0, porEntregar: 0, aCobrar: 0, cobrado: 0, efectivo: 0, transferencias: 0, falta: 0, conDeuda: 0 };
  pedidos.forEach((p) => {
    const e = estadoEntrega(p);
    if (e === 'entregado') r.entregados += 1; else if (e === 'no-entregado') r.noEntregados += 1; else r.porEntregar += 1;
    r.aCobrar += aCobrarDe(p);
    r.cobrado += cobradoDe(p);
    r.efectivo += cobradoDe(p, 'efectivo');
    r.transferencias += cobradoDe(p, 'transferencia');
    if (e === 'entregado' && faltaCobrar(p) > 0) { r.falta += faltaCobrar(p); r.conDeuda += 1; }
  });
  ['aCobrar', 'cobrado', 'efectivo', 'transferencias', 'falta'].forEach((k) => { r[k] = redondear(r[k]); });
  return r;
};

/** Los cobros que siguen valiendo (sin los anulados ni sus anulaciones). */
export const cobrosVigentes = (pedido) => {
  const cobros = pedido?.cobros || [];
  const anulados = new Set(cobros.map((c) => c.anula).filter(Boolean));
  return cobros.filter((c) => !c.anula && !anulados.has(c.id));
};

/** Corregir un error sin borrar nada: se anota el mismo monto en negativo, apuntando al cobro anulado. */
export const armarAnulacion = (cobro, { por, ahora = new Date() }) => ({
  id: `an-${cobro.id}`, anula: cobro.id, monto: -cobro.monto, medio: cobro.medio, hora: ahora.toISOString(), por: por || '',
});

const sumaDelChofer = (c) => redondear((c.pagos || []).filter((x) => x.origen === 'chofer').reduce((s, x) => s + (Number(x.monto) || 0), 0));

/** ¿Alguien anotó a mano en Mi Reparto un pago de esta fila? Entonces no se la toca. */
const tocadaAMano = (c) => Math.abs((Number(c.paymentAmount) || 0) - sumaDelChofer(c)) > 0.005;

/**
 * Pasa lo que informó el chofer a las filas de la lista de Mi Reparto (las que traen `pedidoId`).
 * No toca las demás, ni las que tienen un pago cargado a mano. Si no hay nada que cambiar devuelve la misma fila.
 */
export const aplicarCobrosALista = (clientes = [], pedidos = []) => {
  const porId = new Map(pedidos.map((p) => [p.id, p]));
  return clientes.map((c) => {
    const p = c.pedidoId ? porId.get(c.pedidoId) : null;
    if (!p || tocadaAMano(c)) return c;
    const pagado = cobradoDe(p);
    if (pagado === sumaDelChofer(c)) return c;
    const total = Number(c.billAmount) || 0;
    return {
      ...c,
      paymentAmount: pagado,
      paymentStatus: pagado <= 0 ? 'pending' : pagado + 0.005 >= total ? 'paid' : 'partial',
      pagos: cobrosVigentes(p).map((x) => ({ monto: x.monto, medio: x.medio, fecha: String(x.hora || '').slice(0, 10), timestamp: x.hora, origen: 'chofer' })),
    };
  });
};

/** ¿La lista ya refleja los cobros del chofer? (para avisar si falta pasarlos) */
export const listaAlDia = (clientes = [], pedidos = []) => aplicarCobrosALista(clientes, pedidos).every((c, i) => c === clientes[i]);

/** Filas con un pago cargado a mano que no coincide con lo que informó el chofer: las tiene que mirar una persona. */
export const filasEnConflicto = (clientes = [], pedidos = []) => {
  const porId = new Map(pedidos.map((p) => [p.id, p]));
  return clientes.filter((c) => {
    const p = porId.get(c.pedidoId);
    return p && cobradoDe(p) > 0 && tocadaAMano(c) && Math.abs(cobradoDe(p) - Number(c.paymentAmount)) > 0.005;
  });
};
