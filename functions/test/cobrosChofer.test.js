import test from 'node:test';
import assert from 'node:assert/strict';
import { cambiaronCobros, pasarCobros } from '../src/cobrosChofer.js';

const c = (id, monto) => ({ id, monto, medio: 'efectivo', hora: '2027-01-02T12:00:00Z' });
const base = (clientes, pedido) => {
  const guardado = [];
  const lista = { exists: true, data: () => ({ clientes }), ref: 'lista' };
  return {
    guardado,
    collection: (n) => (n === 'repartos'
      ? { where: () => ({ limit: () => ({ get: async () => ({ empty: !clientes, docs: [{ ref: 'lista' }] }) }) }) }
      : { doc: () => 'pedido' }),
    runTransaction: (fn) => fn({ get: async (r) => (r === 'lista' ? lista : { exists: !!pedido, data: () => pedido }), update: (r, d) => guardado.push(d) }),
  };
};

test('solo mira los pedidos de un reparto a los que les cambió un cobro', () => {
  assert.equal(cambiaronCobros({}, { repartoId: 'r', cobros: [c('a', 1)] }), true);
  assert.equal(cambiaronCobros({ cobros: [c('a', 1)] }, { repartoId: 'r', cobros: [c('a', 1)], estado: 'x' }), false);
  assert.equal(cambiaronCobros({}, { cobros: [c('a', 1)] }), false);
});
test('deja pago parcial o total en su fila, y no toca las demás ni lo cargado a mano', async () => {
  const filas = [{ pedidoId: 'p1', billAmount: 100, paymentAmount: 0 }, { pedidoId: 'p2', billAmount: 50, paymentAmount: 0 }];
  let b = base(filas, { cobros: [c('a', 40)] });
  assert.equal(await pasarCobros('p1', 'r', b), true);
  assert.equal(b.guardado[0].clientes[0].paymentStatus, 'partial');
  assert.equal(b.guardado[0].clientes[1], filas[1]);
  b = base([{ pedidoId: 'p1', billAmount: 100, paymentAmount: 30 }], { cobros: [c('a', 100)] });
  assert.equal(await pasarCobros('p1', 'r', b), false);
  assert.equal(b.guardado.length, 0);
  assert.equal(await pasarCobros('p1', 'r', base(null, {})), false);
});
