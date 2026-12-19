import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estaAnulada, motivoNoAnulable, errorMotivo, boletasALiberar, entradaActividad, textoAccion } from './anulacion.js';

test('una factura anulada no se puede anular de nuevo', () => {
  assert.equal(motivoNoAnulable({ id: 'f1' }), '');
  assert.match(motivoNoAnulable({ id: 'f1', anulada: { numero: 1 } }), /ya fue anulada/);
  assert.match(motivoNoAnulable(null), /No hay/);
  assert.equal(estaAnulada({ anulada: { motivo: 'x' } }), true);
});

test('el motivo es obligatorio', () => {
  assert.match(errorMotivo(''), /motivo/);
  assert.match(errorMotivo('  ab '), /motivo/);
  assert.equal(errorMotivo('Error en el precio'), '');
});

test('boletasALiberar: solo las atadas a esa factura', () => {
  const b = [{ id: 1, factura: { id: 'f1' } }, { id: 2, factura: { id: 'f2' } }, { id: 3, factura: null }];
  assert.deepEqual(boletasALiberar(b, 'f1').map((x) => x.id), [1]);
});

test('entradaActividad: guarda quién, qué y cuándo', () => {
  const e = entradaActividad({ accion: 'factura_emitida', usuario: 'Tomás', detalle: 'A 0001-00000130', refId: 'f9', cuando: new Date('2026-12-19T12:00:00Z') });
  assert.equal(e.usuario, 'Tomás');
  assert.equal(e.fecha, '2026-12-19T12:00:00.000Z');
  assert.equal(entradaActividad({ accion: 'x' }).usuario, 'sin identificar');
  assert.equal(textoAccion('factura_anulada'), 'Factura anulada (nota de crédito)');
});
