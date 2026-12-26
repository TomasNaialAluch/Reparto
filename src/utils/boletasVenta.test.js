import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  idBoletaReparto, filasDeReparto, listaDeBoletas, estaFacturada, motivoNoFacturable,
  nuevaBoleta, validarJuntar, itemsParaFactura,
} from './boletasVenta.js';

const repartos = [
  { id: 'r1', date: '2026-12-19', clientes: [
    { id: 'a', clientName: 'Carnicería Don Julio', billAmount: 148500 },
    { id: 'b', clientName: 'Lo de Marta', billAmount: 101200 },
  ] },
  { id: 'r2', date: '2026-12-18', clientes: [{ id: 'c', clientName: 'Almacén Los Pinos', billAmount: '33900' }] },
];

test('ids de boleta de reparto son fijos (no se pueden crear dos veces)', () => {
  assert.equal(idBoletaReparto('r1', 'a'), 'reparto_r1_a');
});

test('filasDeReparto: una por cliente del reparto, con el monto', () => {
  const f = filasDeReparto(repartos, []);
  assert.equal(f.length, 3);
  assert.equal(f[0].total, 148500);
  assert.equal(f[2].total, 33900);
  assert.equal(f[0].soloMonto, true);
});

test('filasDeReparto: no repite la que ya tiene boleta propia', () => {
  const boletas = [{ id: 'reparto_r1_a', origen: 'reparto', fecha: '2026-12-19', total: 148500, factura: null }];
  const f = filasDeReparto(repartos, boletas);
  assert.deepEqual(f.map((x) => x.id), ['reparto_r1_b', 'reparto_r2_c']);
});

test('listaDeBoletas: junta todo sin duplicar y ordena por fecha', () => {
  const boletas = [
    { id: 'reparto_r1_a', origen: 'reparto', fecha: '2026-12-19', clienteNombre: 'Carnicería Don Julio', total: 148500, factura: { id: 'f1', numero: 'A 0001-00000130' } },
    { id: 'x1', origen: 'facturacion', fecha: '2026-12-20', clienteNombre: 'Lo de Marta', total: 500, renglones: [{ producto: 'Nalga', kg: 1, precioKg: 500 }], factura: null },
  ];
  const l = listaDeBoletas(repartos, boletas);
  assert.equal(l.length, 4);
  assert.deepEqual(l.map((b) => b.id), ['x1', 'reparto_r1_a', 'reparto_r1_b', 'reparto_r2_c']);
  assert.equal(l.filter((b) => b.id === 'reparto_r1_a').length, 1);
});

test('motivoNoFacturable: no deja facturar dos veces ni sin monto', () => {
  assert.equal(motivoNoFacturable({ total: 100, factura: null }), '');
  assert.match(motivoNoFacturable({ total: 100, factura: { id: 'f', numero: 'B 0001-00000001' } }), /Ya tiene la factura B 0001-00000001/);
  assert.match(motivoNoFacturable({ total: 0, factura: null }), /monto/);
  assert.equal(estaFacturada({ factura: null }), false);
});

test('nuevaBoleta: calcula total en kg y descarta renglones vacíos', () => {
  const b = nuevaBoleta({
    cliente: { id: 'k1', nombre: 'Don Julio' }, fecha: '2026-12-19',
    renglones: [
      { producto: 'Nalga', kg: '8', precioKg: 10500 },
      { producto: 'Peceto', kg: 5, precioKg: 12900 },
      { producto: 'Vacío', kg: '', precioKg: 9000 },
    ],
  });
  assert.equal(b.total, 148500);
  assert.equal(b.renglones.length, 2);
  assert.equal(b.origen, 'facturacion');
  assert.equal(b.factura, null);
});

test('validarJuntar: mismo cliente y ninguna facturada', () => {
  const a = { id: 1, clienteId: 'k1', fecha: '19/12', factura: null };
  const b = { id: 2, clienteId: 'k1', fecha: '18/12', factura: null };
  assert.equal(validarJuntar([a, b]), '');
  assert.match(validarJuntar([a, { ...b, clienteId: 'k2' }]), /mismo cliente/);
  assert.match(validarJuntar([a, { ...b, factura: { id: 'f' } }]), /ya está facturada/);
  assert.match(validarJuntar([]), /al menos una/);
});

test('itemsParaFactura: detalle en kg o un renglón por el monto', () => {
  const items = itemsParaFactura([
    { fecha: '19/12', total: 148500, renglones: [{ producto: 'Nalga', kg: 8, precioKg: 10500 }, { producto: 'Peceto', kg: 5, precioKg: 12900 }] },
    { fecha: '18/12', total: 33900, renglones: [] },
  ]);
  assert.equal(items.length, 3);
  assert.deepEqual([items[0].descripcion, items[0].cantidad, items[0].precioUnit], ['Nalga', '8', '10500']);
  assert.equal(items[2].precioUnit, '33900');
});

test('repartos viejos: clave `clients` y filas sin id también aparecen, con id estable', async () => {
  const { filasDeReparto } = await import('./boletasVenta.js');
  const filas = filasDeReparto([{ id: 'r9', date: '2026-01-02', clients: [{ clientName: 'Viejo', billAmount: 500 }] }], []);
  assert.equal(filas.length, 1);
  assert.equal(filas[0].id, 'reparto_r9_pos0');
});

test('filasDeReparto: una fila armada desde Pedidos no repite la boleta que ya se creó', () => {
  const rep = [{ id: 'r9', date: '2026-12-24', clientes: [{ id: 'p1', clientName: 'Don Julio', billAmount: 100, boletaId: 'bol1' }] }];
  assert.equal(filasDeReparto(rep, [{ id: 'bol1', total: 100, factura: null }]).length, 0);
  assert.equal(filasDeReparto(rep, []).length, 1);
});
