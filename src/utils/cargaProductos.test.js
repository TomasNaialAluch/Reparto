import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerLista, vistaPrevia, aCrear } from './cargaProductos.js';

test('leerLista: líneas, viñetas, numeración y espacios', () => {
  const l = leerLista('1) Nalga\n- Peceto \n• Bola   de lomo\n\n12. Vacío');
  assert.deepEqual(l, ['Nalga', 'Peceto', 'Bola de lomo', 'Vacío']);
});

test('leerLista: separa por coma o punto y coma', () => {
  assert.deepEqual(leerLista('Nalga, Peceto; Bola de lomo'), ['Nalga', 'Peceto', 'Bola de lomo']);
});

test('leerLista: no rompe números con coma (1,5 kg)', () => {
  assert.deepEqual(leerLista('Asado 1,5 kg'), ['Asado 1,5 kg']);
});

test('vistaPrevia: marca nuevos, existentes (sin tildes ni mayúsculas) y repetidos', () => {
  const p = vistaPrevia(['Nalga', 'PECETO', 'peceto', 'Vacío', 'vacio'], [{ descripcion: 'Peceto', codigo: 2 }]);
  assert.deepEqual(p.map((r) => r.estado), ['nuevo', 'existe', 'existe', 'nuevo', 'repetido']);
  assert.equal(p[1].codigo, 2);
  assert.deepEqual(aCrear(p), ['Nalga', 'Vacío']);
});

test('un producto que ya existe por alias no se duplica y se marca si no tiene código', async () => {
  const { vistaPrevia, aVincular, aCrear } = await import('./cargaProductos.js');
  const existentes = [{ descripcion: 'Asado tira', alias: ['asado tira especial'], codigo: null }];
  const previa = vistaPrevia(['Asado tira especial', 'Nalga'], existentes);
  assert.equal(previa[0].estado, 'existe');
  assert.deepEqual(aVincular(previa), ['Asado tira especial']);
  assert.deepEqual(aCrear(previa), ['Nalga']);
});
