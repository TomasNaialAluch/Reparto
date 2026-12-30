import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  boletaParaCliente, coincideBoleta, coincidePedido, leerRegistro, paginar, pedidoParaCliente, POR_PAGINA,
} from '../src/cuentasClientes.js';

test('registro: pide nombre, local, dirección y teléfono válidos', () => {
  const ok = { nombre: ' Ana  Pérez ', local: 'Carnicería Ana', direccion: 'Rodó 6341, CABA', telefono: '+54 9 11 5555-1234' };
  assert.deepEqual(leerRegistro(ok), { ...ok, nombre: 'Ana Pérez' });
  for (const malo of [{ nombre: 'A' }, { local: '' }, { direccion: 'x' }, { telefono: 'abc' }, { telefono: '123' }]) {
    assert.throws(() => leerRegistro({ ...ok, ...malo }), { code: 'invalid-argument' });
  }
});

test('el pedido que ve el cliente no trae nada interno', () => {
  const p = pedidoParaCliente('p1', {
    fecha: '2026-12-01', estado: 'armado', clienteId: 'c1', notas: 'debe mucho', telefono: '1155',
    renglones: [{ id: 'x', texto: '10 kg bondiola', hecha: true }, 'texto suelto'],
  });
  assert.deepEqual(p, { id: 'p1', fecha: '2026-12-01', estado: 'armado', renglones: ['10 kg bondiola', 'texto suelto'] });
});

test('los avisos internos no se muestran como pedidos', () => {
  assert.equal(pedidoParaCliente('p', { fecha: '2026-12-01', renglones: ['⚠ Quiere hablar con una persona', 'hola'] }), null);
  assert.equal(pedidoParaCliente('p', { fecha: '2026-12-01', etiqueta: 'descartado', renglones: ['10 kg bondiola'] }), null);
});

test('la boleta que ve el cliente no trae factura, costos ni quién la cargó', () => {
  const b = boletaParaCliente('b1', {
    fecha: '2026-12-01', total: 1000, aPagar: 900, clienteId: 'c1', clienteNombre: 'X', costo: 5, factura: { id: 'f', numero: 3 }, creadoPor: 'juan',
    renglones: [{ producto: 'Bondiola', kg: 2, precioKg: 500, subtotal: 1000, costoKg: 300 }],
    ajustes: [{ tipo: 'descuento', motivo: 'x', monto: -100, usuario: 'juan' }],
  });
  assert.deepEqual(Object.keys(b).sort(), ['aPagar', 'ajustes', 'anulada', 'fecha', 'id', 'renglones', 'total']);
  assert.deepEqual(Object.keys(b.renglones[0]).sort(), ['kg', 'precioKg', 'producto', 'subtotal']);
  assert.deepEqual(Object.keys(b.ajustes[0]).sort(), ['monto', 'motivo', 'tipo']);
});

test('buscadores', () => {
  assert.ok(coincidePedido({ fecha: '2026-12-01', renglones: ['10 kg Bondiola'] }, 'bondi'));
  assert.ok(!coincidePedido({ fecha: '2026-12-01', renglones: ['10 kg Bondiola'] }, 'pechito'));
  assert.ok(coincideBoleta({ fecha: '2026-12-01', total: 1000, renglones: [{ producto: 'Pechito' }] }, 'pech'));
  assert.ok(coincidePedido({ fecha: 'x', renglones: [] }, ''));
});

// Una "base" de mentira: 25 pedidos de c1 y 5 de c2, de la fecha más nueva a la más vieja.
const docs = [
  ...Array.from({ length: 25 }, (_, i) => ({ id: `a${String(99 - i).padStart(2, '0')}`, data: { clienteId: 'c1', fecha: `2026-12-${String(25 - i + (i > 24 ? 0 : 0)).padStart(2, '0')}`, renglones: [i % 5 === 0 ? 'bondiola' : 'pechito'] } })),
];
const leerFalso = async ({ clienteId, desde, lote }) => {
  let l = docs.filter((d) => d.data.clienteId === clienteId);
  if (desde) l = l.filter((d) => d.data.fecha < desde[0] || (d.data.fecha === desde[0] && d.id < desde[1]));
  return l.slice(0, lote);
};
const armar = (id, p) => pedidoParaCliente(id, p);

test('paginar: de a páginas, sin repetir ni perder, y termina', async () => {
  const vistos = [];
  let cursor = null;
  let vueltas = 0;
  do {
    const r = await paginar({ coleccion: 'pedidos', clienteId: 'c1', cursor, limite: 10, buscar: '', armar, coincide: coincidePedido, leer: leerFalso });
    assert.ok(r.items.length <= 10);
    vistos.push(...r.items.map((i) => i.id));
    cursor = r.siguiente;
    vueltas += 1;
  } while (cursor && vueltas < 10);
  assert.equal(vistos.length, 25);
  assert.equal(new Set(vistos).size, 25);
  assert.equal(vueltas, 3);
});

test('paginar: con buscador junta coincidencias de varias lecturas', async () => {
  const r = await paginar({ coleccion: 'pedidos', clienteId: 'c1', cursor: null, limite: 3, buscar: 'bondiola', armar, coincide: coincidePedido, leer: leerFalso });
  assert.equal(r.items.length, 3);
  assert.ok(r.items.every((i) => i.renglones[0] === 'bondiola'));
  const r2 = await paginar({ coleccion: 'pedidos', clienteId: 'c1', cursor: r.siguiente, limite: 3, buscar: 'bondiola', armar, coincide: coincidePedido, leer: leerFalso });
  assert.equal(r2.items.length, 2);
  assert.equal(r2.siguiente, null);
});

test('paginar: nunca devuelve pedidos de otro cliente y rechaza un cursor raro', async () => {
  const r = await paginar({ coleccion: 'pedidos', clienteId: 'c2', cursor: null, limite: 10, buscar: '', armar, coincide: coincidePedido, leer: leerFalso });
  assert.deepEqual(r.items, []);
  assert.equal(r.siguiente, null);
  await assert.rejects(paginar({ coleccion: 'pedidos', clienteId: 'c1', cursor: 'x/y|z', armar, coincide: coincidePedido, leer: leerFalso }), { code: 'invalid-argument' });
  assert.equal(POR_PAGINA, 10);
});
