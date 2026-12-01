import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXTOS, responder } from '../src/cerebro.js';
import { normalizarNombre } from '../src/compartido/nombres.js';
import { conProductos } from '../src/productos.js';

const cargados = ['Bondiola', 'Bondiola C', 'Carre', 'Churrasquito', 'Jamon', 'Morcilla', 'Paleta', 'Panceta', 'Puro', 'Ribs', 'Salchicha'];
const cortes = conProductos(cargados.map((nombre, i) => ({ id: `c${i}`, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] })));
const hablar = (texto, entrada = {}, llm = null) => responder(
  { canal: 'web', estado: 'menu', texto, ahora: new Date('2026-12-01T14:42:00Z'), ...entrada }, { cortes, llm }
);

test('entiende el pedido con o sin comas y con frases de arranque', async () => {
  for (const texto of [
    'Quiero pedir 2 pechos y 2 carre', 'quiero 2 pechos 2 carre', '2 pechos 2 carre', 'pechos 2 carre 2',
    'hola necesito hacer un pedido de 2 pechos, 2 carre', 'mandame dos pechos y dos carre',
  ]) {
    const r = await hablar(texto.replace(' hacer', ''));
    assert.equal(r.estado, 'completar', `${texto}: ${r.respuestas[0]}`);
    assert.deepEqual(r.pendiente.renglones, ['2 Pechito', '2 Carre'], texto);
  }
});

test('kilos pegados, un solo producto y detalles', async () => {
  assert.deepEqual((await hablar('necesito 10kg paleta 25 kg jamon')).pendiente.renglones, ['10 kg Paleta', '25 kg Jamon']);
  assert.deepEqual((await hablar('necesito 2 pechos')).pendiente.renglones, ['2 Pechito']);
  assert.deepEqual((await hablar('quiero 3 bondiolas chicas 2 carre')).pendiente.renglones, ['3 Bondiola (chicas)', '2 Carre']);
});

test('si no se puede separar, pide comas una vez y después va a revisión', async () => {
  const texto = 'quiero 2 pechos carre 3 bondiola';
  const r = await hablar(texto);
  assert.equal(r.respuestas[0], TEXTOS.usarComas);
  assert.equal(r.estado, 'pedido');
  const otra = await hablar(texto, { estado: r.estado, pendiente: r.pendiente });
  assert.equal(otra.accion?.tipo, 'revisar');
});

test('la IA no puede perder cantidades', async () => {
  const llm = async () => ({ respondible: false, respuesta: '', pedido: '2 carre' });
  const r = await hablar('2 cosas raras y 2 carre', {}, llm);
  assert.notEqual(r.estado, 'completar');
  assert.equal(r.accion?.tipo, 'revisar');
});
