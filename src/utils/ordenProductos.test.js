import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parecido, proponerOrden, numerar } from './ordenProductos.js';

const P = (id, descripcion, codigo = null) => ({ id, descripcion, codigo });

test('parecido: ignora tildes, mayúsculas, "de" y plurales', () => {
  assert.ok(parecido('Chorizo de Cerdo', 'chorizo cerdo') >= 0.7);
  assert.ok(parecido('Milanesas', 'Milanesa') >= 0.7);
  assert.ok(parecido('Nalga', 'Peceto') < 0.3);
});
test('propone unir los parecidos y numerar el resto a continuación del último código', () => {
  const filas = proponerOrden([P('1', 'Chorizo de Cerdo', 5), P('2', 'Chorizo cerdo'), P('3', 'Vacío')]);
  assert.equal(filas.find((f) => f.producto.id === '2').accion, 'unir');
  const v = filas.find((f) => f.producto.id === '3');
  assert.equal(v.accion, 'numerar');
  assert.equal(v.codigoNuevo, 6);
});
test('numerar: lo que se une no gasta número', () => {
  const productos = [P('1', 'A', 3), P('2', 'B'), P('3', 'C')];
  const filas = [
    { producto: productos[1], candidato: productos[0], accion: 'numerar' },
    { producto: productos[2], candidato: null, accion: 'numerar' },
  ];
  assert.deepEqual(numerar(filas, productos).map((f) => f.codigoNuevo), [4, 5]);
});
