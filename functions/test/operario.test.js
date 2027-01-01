import test from 'node:test';
import assert from 'node:assert/strict';
import { soloNombres } from '../src/operario.js';

test('operario: recibe solo id y nombre de los clientes activos', () => {
  assert.deepEqual(soloNombres([
    { id: '2', nombre: 'Zoe', roles: { cliente: true }, precios: { a: 1 }, contacto: { telefono: '1' } }, { id: '1', nombre: 'Ana', roles: { cliente: true }, activo: true },
    { id: '3', nombre: 'Baja', roles: { cliente: true }, activo: false }, { id: '4', nombre: 'Proveedor', roles: { proveedor: true } },
  ]), [{ id: '1', nombre: 'Ana' }, { id: '2', nombre: 'Zoe' }]);
});
