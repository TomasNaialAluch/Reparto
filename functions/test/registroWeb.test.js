import test from 'node:test';
import assert from 'node:assert/strict';
import { leerContacto, pedidoParaHoy } from '../src/registroWeb.js';

const contacto = { nombre: 'Cliente Prueba', telefono: '11 1234-5678' };
const reloj = { fecha: '2026-11-21', minutos: 1200, dow: 6 }; // sábado a la noche

test('leerContacto exige nombre y un teléfono posible', () => {
  assert.deepEqual(leerContacto('  Ana   Paz ', ' 11 1234-5678 '), { nombre: 'Ana Paz', telefono: '11 1234-5678' });
  for (const [n, t] of [['', '1112345678'], ['Ana', '123'], ['Ana', 'no tengo'], ['Ana', undefined], [{}, '1112345678'], ['x'.repeat(61), '1112345678']]) {
    assert.equal(leerContacto(n, t), null, `${n} / ${t}`);
  }
});

test('un pedido confirmado va con su día, nombre, teléfono y entrega', () => {
  const p = pedidoParaHoy({ accion: { tipo: 'crearPedido', fecha: '2026-11-23', entrega: 'retiro', renglones: ['8 Carré'] }, texto: '1', contacto, reloj });
  assert.equal(p.fecha, '2026-11-23');
  assert.equal(p.cliente, 'Cliente Prueba · 11 1234-5678 (web, retira)');
  assert.deepEqual(p.renglones, ['8 Carré']);
});

test('para revisar: guarda lo que escribió, en el próximo día abierto', () => {
  const p = pedidoParaHoy({ accion: { tipo: 'revisar', renglones: [{ texto: 'matambre' }] }, texto: '5 matambre\nurgente', contacto, reloj });
  assert.equal(p.fecha, '2026-11-23');
  assert.deepEqual(p.renglones, ['⚠ Revisar pedido', '5 matambre', 'urgente']);
});

test('pase a persona: dice el motivo y conserva el pedido o la pregunta', () => {
  const envio = pedidoParaHoy({ accion: { tipo: 'humano', motivo: 'envio', renglones: ['8 Carré'] }, texto: '2', contacto, reloj });
  assert.deepEqual(envio.renglones, ['⚠ Pide envío', '8 Carré']);
  const pregunta = pedidoParaHoy({ accion: { tipo: 'humano', motivo: 'sinRespuesta', texto: '¿Hay lechón?' }, texto: '¿Hay lechón?', contacto, reloj });
  assert.deepEqual(pregunta.renglones, ['⚠ Hizo una pregunta que el bot no sabe', '¿Hay lechón?']);
});

test('lo demás no anota nada', () => {
  for (const accion of [null, { tipo: 'ia' }, { tipo: 'baja' }]) {
    assert.equal(pedidoParaHoy({ accion, texto: 'x', contacto, reloj }), null);
  }
});

test('un pedido descartado se anota con la etiqueta; uno completo, sin ella', () => {
  const contacto = { nombre: 'Prueba', telefono: '11 1234 5678' };
  const reloj = { fecha: '2026-11-17', minutos: 540, dow: 2 };
  const anotar = (pedido) => pedidoParaHoy({ accion: { tipo: 'humano', motivo: 'pidio', renglones: ['8 Carré'], pedido }, texto: '2', contacto, reloj });
  const descartado = anotar('descartado');
  assert.equal(descartado.etiqueta, 'descartado');
  assert.deepEqual(descartado.renglones, ['⚠ Quiere hablar con una persona · DESCARTÓ el pedido', '8 Carré']);
  const completo = anotar('completo');
  assert.equal(completo.etiqueta, undefined);
  const presupuesto = pedidoParaHoy({ accion: { tipo: 'humano', motivo: 'presupuesto', renglones: ['8 Carré'], texto: '' }, texto: '8 carre', contacto, reloj });
  assert.equal(presupuesto.etiqueta, 'presupuesto');
  assert.deepEqual(presupuesto.renglones, ['⚠ Pide presupuesto', '8 Carré']);
  assert.match(completo.renglones[0], /pedido completo/);
});
