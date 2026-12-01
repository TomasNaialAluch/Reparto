import test from 'node:test';
import assert from 'node:assert/strict';
import { responder } from '../src/cerebro.js';
import { normalizarNombre } from '../src/compartido/nombres.js';

const mk = (nombre, i) => ({ id: `c${i}`, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] });
const cortes = ['Carré', 'Pechito', 'Bondiola', 'Jamón', 'Chorizo mezcla', 'Chorizo bombón',
  'Morcilla atada', 'Morcilla bombón', 'Morcilla rosca', 'Salchicha fresca'].map(mk);
const MARTES_9 = new Date('2026-11-17T12:00:00Z');

/** Una conversación: devuelve la respuesta al último mensaje. */
const charla = async (mensajes, inicio = {}) => {
  let previa = inicio;
  for (const texto of mensajes) {
    previa = await responder(
      { canal: 'web', estado: previa.estado, pendiente: previa.pendiente, texto, ahora: MARTES_9 },
      { cortes, llm: null }
    );
  }
  return previa;
};
const anotado = (r) => {
  assert.equal(r.estado, 'completar', r.respuestas.join('\n'));
  return r.pendiente.renglones;
};

test('los kilos que alcanzan para una pieza se anotan literal', async () => {
  for (const kg of [5, 6, 8, 9, 12]) {
    assert.deepEqual(anotado(await charla([`${kg} kg de pechito`])), [`${kg} kg Pechito`]);
  }
  assert.deepEqual(anotado(await charla(['6 kg de carre, 3 pechitos, 2 jamon'])), ['6 kg Carré', '3 Pechito', '2 Jamón']);
});

test('menos que una pieza: explica y pregunta, sin perder el resto', async () => {
  const r = await charla(['6 kg de carre y 3 kg de pechito']);
  assert.equal(r.estado, 'aclarar');
  assert.match(r.respuestas[0], /Anoté:\n6 kg Carré/);
  assert.match(r.respuestas[0], /No te podemos vender 3 kg de Pechito/);
  assert.match(r.respuestas[0], /por pieza.*5 kg/);
});

test('respuestas a la corrección por pieza', async () => {
  const base = '6 kg de carre y 2 kg de pechito';
  assert.deepEqual(anotado(await charla([base, '1'])), ['6 kg Carré', '1 Pechito']);
  assert.deepEqual(anotado(await charla([base, 'dale'])), ['6 kg Carré', '1 Pechito']);
  assert.deepEqual(anotado(await charla([base, '7 kg'])), ['6 kg Carré', '7 kg Pechito']);
  assert.deepEqual(anotado(await charla([base, 'sacalo'])), ['6 kg Carré']);
  assert.deepEqual(anotado(await charla([base, '2 pechitos'])), ['6 kg Carré', '2 Pechito']);
  assert.equal((await charla([base, '4 kg'])).estado, 'aclarar');
});

test('morcilla: pregunta el tipo y después cuántos ganchos', async () => {
  const tipo = await charla(['morcilla']);
  assert.equal(tipo.estado, 'aclarar');
  assert.match(tipo.respuestas[0], /Atada: gancho de unos 5 kg/);
  assert.match(tipo.respuestas[0], /Rosca/);
  assert.doesNotMatch(tipo.respuestas[0], /medio gancho/);
  const cuantos = await charla(['morcilla', 'rosca']);
  assert.match(cuantos.respuestas[0], /Morcilla rosca se vende por gancho entero/);
  assert.deepEqual(anotado(await charla(['morcilla', 'rosca', '2'])), ['2 ganchos Morcilla rosca']);
  assert.deepEqual(anotado(await charla(['morcilla', '2 de rosca'])), ['2 ganchos Morcilla rosca']);
});

test('"1 morcilla" no se adivina y no frena el resto', async () => {
  const r = await charla(['6 kg de carre, 3 pechitos, 1 morcilla']);
  assert.equal(r.estado, 'aclarar');
  assert.match(r.respuestas[0], /Anoté:\n6 kg Carré\n3 Pechito\n\n¿Qué morcilla querés\?/);
  assert.deepEqual(
    anotado(await charla(['6 kg de carre, 3 pechitos, 1 morcilla', 'bombon', '1'])),
    ['6 kg Carré', '3 Pechito', '1 gancho Morcilla bombón']
  );
});

test('chorizo: gancho o medio gancho', async () => {
  const r = await charla(['2 kg de chorizo mezcla']);
  assert.match(r.respuestas[0], /No te podemos vender 2 kg/);
  assert.match(r.respuestas[0], /medio gancho \(unos 5 a 6 kg\)/);
  assert.deepEqual(anotado(await charla(['2 kg de chorizo mezcla', 'medio'])), ['medio gancho Chorizo mezcla']);
  assert.deepEqual(anotado(await charla(['medio gancho de chorizo mezcla'])), ['medio gancho Chorizo mezcla']);
  assert.deepEqual(anotado(await charla(['un gancho de chorizo bombon'])), ['1 gancho Chorizo bombón']);
  assert.deepEqual(anotado(await charla(['8 kg de chorizo mezcla'])), ['8 kg Chorizo mezcla']);
});

test('agregar chorizo a un pedido ya anotado', async () => {
  const r = await charla(['3 pechitos', 'agregame 2 kg de chorizo']);
  assert.equal(r.estado, 'aclarar');
  assert.match(r.respuestas[0], /Anoté:\n3 Pechito/);
  assert.match(r.respuestas[0], /¿Qué chorizo querés\?/);
  assert.deepEqual(
    anotado(await charla(['3 pechitos', 'agregame 2 kg de chorizo', 'mezcla', 'medio gancho'])),
    ['3 Pechito', 'medio gancho Chorizo mezcla']
  );
});

test('morcilla entera: medio gancho se corrige', async () => {
  const r = await charla(['medio gancho de morcilla rosca']);
  assert.equal(r.estado, 'aclarar');
  assert.match(r.respuestas[0], /gancho entero/);
});

test('si no se entiende, repregunta y al final pasa a una persona', async () => {
  const r = await charla(['morcilla', 'qsy', 'qsy', 'qsy']);
  assert.equal(r.estado, 'humano');
  assert.equal(r.accion.tipo, 'humano');
});

test('desde la duda se puede pedir una persona o volver al menú', async () => {
  assert.equal((await charla(['morcilla', 'persona'])).estado, 'resolver');
  assert.equal((await charla(['morcilla', 'persona', '2'])).accion.pedido, 'descartado');
  assert.equal((await charla(['morcilla', 'menú'])).estado, 'menu');
});

test('lo que se guarda entre mensajes no tiene undefined', async () => {
  const r = await charla(['6 kg de carre, 1 morcilla']);
  assert.deepEqual(JSON.parse(JSON.stringify(r.pendiente)), r.pendiente);
});
