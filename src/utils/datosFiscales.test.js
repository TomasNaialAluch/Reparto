import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cuitValido, formatearCuit, errorFiscal, faltantesParaFacturar, tipoFacturaSugerido,
  precioKgDe, leerPrecio, totalizar,
} from './datosFiscales.js';

test('CUIT: valida el dígito verificador', () => {
  assert.equal(cuitValido('30-71234567-8'), false); // ejemplo de la maqueta, no es real
  assert.equal(cuitValido('20-12345678-6'), true);
  assert.equal(cuitValido('30-50001091-2'), true);
  assert.equal(cuitValido('1234'), false);
  assert.equal(cuitValido(''), false);
});

test('CUIT: se formatea con guiones', () => {
  assert.equal(formatearCuit('20123456786'), '20-12345678-6');
  assert.equal(formatearCuit('abc'), 'abc');
});

test('errorFiscal: vacío es válido, mal escrito avisa en simple', () => {
  assert.equal(errorFiscal({ tipoDoc: 'CUIT', nroDoc: '' }), '');
  assert.match(errorFiscal({ tipoDoc: 'CUIT', nroDoc: '123' }), /CUIT/);
  assert.equal(errorFiscal({ tipoDoc: 'CUIT', nroDoc: '20-12345678-6' }), '');
  assert.equal(errorFiscal({ tipoDoc: 'DNI', nroDoc: '12345678' }), '');
  assert.match(errorFiscal({ tipoDoc: 'DNI', nroDoc: '12' }), /DNI/);
});

test('faltantesParaFacturar: consumidor final no pide nada; inscripto pide CUIT y domicilio', () => {
  assert.deepEqual(faltantesParaFacturar({ fiscal: { condicionIVA: 'CONSUMIDOR FINAL' } }), []);
  assert.deepEqual(faltantesParaFacturar({ fiscal: { condicionIVA: 'RESP. INSCRIPTO' } }), ['CUIT', 'domicilio']);
  assert.deepEqual(
    faltantesParaFacturar({ fiscal: { condicionIVA: 'RESP. INSCRIPTO', nroDoc: '20123456786' }, contacto: { direccion: 'Calle 1' } }),
    []
  );
});

test('tipoFacturaSugerido', () => {
  assert.equal(tipoFacturaSugerido('RESP. INSCRIPTO'), 'Factura A');
  assert.equal(tipoFacturaSugerido('CONSUMIDOR FINAL'), 'Factura B');
});

test('precioKgDe: devuelve el precio o null', () => {
  const c = { precios: { p1: { precioKg: 10500 }, p2: { precioKg: '' }, p3: { precioKg: 0 } } };
  assert.equal(precioKgDe(c, 'p1'), 10500);
  assert.equal(precioKgDe(c, 'p2'), null);
  assert.equal(precioKgDe(c, 'p3'), null);
  assert.equal(precioKgDe(c, 'zzz'), null);
});

test('leerPrecio: acepta formatos argentinos', () => {
  assert.equal(leerPrecio('10.500'), 10500);
  assert.equal(leerPrecio('10.500,50'), 10500.5);
  assert.equal(leerPrecio('$ 1.234.567'), 1234567);
  assert.equal(leerPrecio('10500.5'), 10500.5);
  assert.ok(Number.isNaN(leerPrecio('abc')));
  assert.ok(Number.isNaN(leerPrecio('')));
});

test('totalizar: kg × precio por kg, sin errores de redondeo', () => {
  const { renglones, total } = totalizar([
    { producto: 'Nalga', kg: 8, precioKg: 10500 },
    { producto: 'Peceto', kg: '5', precioKg: '12900' },
    { producto: 'Vacío', kg: 0.3, precioKg: 0.1 },
  ]);
  assert.equal(renglones[0].subtotal, 84000);
  assert.equal(renglones[1].subtotal, 64500);
  assert.equal(total, 148500.03);
});
