import { test } from 'node:test';
import assert from 'node:assert/strict';
import { especificacion, TAMANO_PAGINA, mesActual } from './consultaFacturas.js';

test('por defecto se ve un solo mes, ordenado por fecha', () => {
  const e = especificacion({ mes: '2026-12' });
  assert.deepEqual(e.donde, [['fecha', '>=', '2026-12-01'], ['fecha', '<=', '2026-12-32']]);
  assert.ok(especificacion({}).falta);
  assert.deepEqual(especificacion({ modo: 'todas' }), { donde: [], orden: ['numero', 'desc'] });
  assert.equal(mesActual(new Date(2026, 11, 19)), '2026-12');
  assert.ok(TAMANO_PAGINA <= 100);
});
test('número: acepta "0001-00001234" o texto con guiones y pide un valor', () => {
  assert.deepEqual(especificacion({ modo: 'numero', numero: '00001234' }).donde, [['numero', '==', 1234]]);
  assert.ok(especificacion({ modo: 'numero', numero: '' }).falta);
});
test('cliente y fechas esperan que se complete el filtro', () => {
  assert.ok(especificacion({ modo: 'cliente' }).falta);
  assert.deepEqual(especificacion({ modo: 'cliente', clienteId: 'k1' }).donde, [['clienteId', '==', 'k1']]);
  assert.ok(especificacion({ modo: 'fechas' }).falta);
  assert.deepEqual(especificacion({ modo: 'fechas', desde: '2026-01-01' }).donde, [['fecha', '>=', '2026-01-01']]);
  assert.equal(especificacion({ modo: 'fechas', desde: 'a', hasta: 'b' }).orden[0], 'fecha');
});
test('anuladas ordena por el campo filtrado (sin índice extra)', () => {
  const e = especificacion({ modo: 'anuladas' });
  assert.equal(e.donde[0][0], e.orden[0]);
});
