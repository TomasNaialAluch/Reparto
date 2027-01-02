import test from 'node:test';
import assert from 'node:assert/strict';
import { responder } from '../src/cerebro.js';
import { normalizarNombre } from '../src/compartido/nombres.js';
import { conProductos } from '../src/productos.js';

const mk = (nombre, i) => ({ id: `c${i}`, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] });
const cortes = ['Carré', 'Pechito', 'Bondiola', 'Jamón', 'Chorizo mezcla', 'Chorizo bombón',
  'Morcilla atada', 'Morcilla bombón', 'Morcilla rosca', 'Salchicha fresca'].map(mk);
const MARTES_9 = new Date('2026-11-17T12:00:00Z');

/** Una conversación: devuelve la respuesta al último mensaje. */
const charla = async (mensajes, inicio = {}) => {
  let previa = inicio;
  for (const texto of mensajes) {
    previa = await responder(
      { canal: 'web', conCuenta: true, estado: previa.estado, pendiente: previa.pendiente, texto, ahora: MARTES_9 },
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
  const r = await charla(['6 kg de carre, 2 kg de chorizo mezcla']);
  assert.match(r.respuestas[0], /No te podemos vender 2 kg/);
  assert.match(r.respuestas[0], /medio gancho \(unos 5 a 6 kg\)/);
  assert.deepEqual(anotado(await charla(['6 kg de carre, 2 kg de chorizo mezcla', 'medio'])), ['6 kg Carré', 'medio gancho Chorizo mezcla']);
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

// ── Minorista o mayorista ──
test('pocos kilos es una compra por menor: se manda a Rosita sin pedir datos', async () => {
  for (const texto of ['hola quiero 1 kg de nalga', '2 kg de bondiola', '2 kg de chorizo mezcla', '1 kg de carre y 2 kg de pechito']) {
    for (const estado of ['menu', 'pedido', 'presupuesto']) {
      const r = await charla([texto], { estado });
      assert.equal(r.accion?.tipo, 'minorista', `${estado}: ${texto}`);
      assert.equal(r.estado, 'menu');
      assert.match(r.respuestas[0], /rosita-lista\.web\.app/);
      assert.match(r.respuestas[0], /por pieza/);
    }
  }
});

test('piezas, ganchos o desde 5 kg siguen como mayorista', async () => {
  for (const texto of ['2 bondiolas', '5 kg de pechito', '1 gancho de chorizo bombon', '6 kg de carre y 3 kg de pechito']) {
    const r = await charla([texto]);
    assert.notEqual(r.accion?.tipo, 'minorista', texto);
  }
});

test('un pedido por menor se clasifica aunque la página haya quedado esperando a una persona', async () => {
  const web = await charla(['quiero 2 kg de carre'], { estado: 'humano' });
  assert.equal(web.accion?.tipo, 'minorista');
  const whatsapp = await responder({ canal: 'whatsapp', estado: 'humano', texto: 'quiero 2 kg de carre' }, { cortes });
  assert.deepEqual(whatsapp.respuestas, []);
});

test('quien se corrige ("perdón, 2 carré") pide 2 piezas', async () => {
  for (const texto of ['perdon 2 carre', 'Perdón, 2 carré', 'no, mejor 2 carre', 'me equivoqué, quiero 2 carre', 'quise decir 2 carre']) {
    assert.deepEqual(anotado(await charla(['quiero 2 kg de carre', texto])), ['2 Carré'], texto);
  }
});

test('preguntar el precio de un corte se contesta con el precio, sin pedir datos', async () => {
  const precios = [{ corte: 'Manta', precioKg: 7700 }, { corte: 'Carre', precioKg: 7600 }];
  const preguntar = (texto, estado = 'menu') => responder({ canal: 'web', estado, texto, ahora: MARTES_9 }, { cortes, precios, llm: null });
  for (const texto of ['el precio del carre cuanto es', 'cuánto sale el carré?', 'carre precio', 'hola, a cuanto está el carre']) {
    for (const estado of ['menu', 'pedido', 'presupuesto', 'humano']) {
      const r = await preguntar(texto, estado);
      assert.match(r.respuestas[0], /Carre: \$\s?7\.600/, `${estado}: ${texto}`);
      assert.equal(r.accion, null);
    }
  }
  assert.match((await preguntar('pecho manta precio')).respuestas[0], /Manta: \$\s?7\.700/);
  const sinCargar = await preguntar('el precio del pechito cuanto es');
  assert.match(sinCargar.respuestas[0], /No tengo cargado el precio de Pechito/);
  assert.equal(sinCargar.accion, null);
  assert.equal((await preguntar('el precio del carre', 'confirmando')).estado, 'confirmando');
});

test('pecho, pechito y manta son el mismo corte', async () => {
  const catalogo = conProductos([mk('Manta', 99)]);
  assert.equal(catalogo.filter((c) => c.nombre === 'Pechito').length, 1);
  assert.ok(!catalogo.some((c) => c.nombre === 'Manta'));
  const precios = [{ corte: 'Manta', precioKg: 7700 }];
  const decir = (texto) => responder({ canal: 'web', estado: 'menu', texto, ahora: MARTES_9 }, { cortes: catalogo, precios, llm: null });
  for (const nombre of ['pecho', 'pechos', 'pechito', 'pechitos', 'manta', 'mantas', 'pecho manta', 'pechito de cerdo']) {
    assert.deepEqual(anotado(await decir(`2 ${nombre}`)), ['2 Pechito'], nombre);
    assert.match((await decir(`cuanto sale el ${nombre}`)).respuestas[0], /Manta: \$\s?7\.700/, nombre);
  }
  assert.equal((await decir('quiero 2 kg de pechito')).accion.tipo, 'minorista');
});

test('pernil es el mismo corte que el jamón (el bot sigue mostrando Jamón)', async () => {
  const catalogo = conProductos([mk('Jamón', 99)]);
  assert.equal(catalogo.filter((c) => c.nombre === 'Jamón').length, 1);
  const precios = [{ corte: 'Jamón', precioKg: 5500 }];
  const decir = (texto) => responder({ canal: 'web', estado: 'menu', texto, ahora: MARTES_9 }, { cortes: catalogo, precios, llm: null });
  for (const nombre of ['jamon', 'jamón', 'pernil', 'perniles', 'pernil de cerdo', 'pernil cerdo']) {
    assert.deepEqual(anotado(await decir(`2 ${nombre}`)), ['2 Jamón'], nombre);
    assert.match((await decir(`cuanto sale el ${nombre}`)).respuestas[0], /Jamón: \$\s?5\.500/, nombre);
  }
});

test('puro cerdo se vende por gancho, no por pieza', async () => {
  const catalogo = conProductos([]);
  const decir = (texto) => responder({ canal: 'web', estado: 'menu', texto, ahora: MARTES_9 }, { cortes: catalogo, precios: [], llm: null });
  for (const texto of ['2 puro cerdo', 'quiero 5 kg de puro cerdo']) {
    const r = await decir(texto);
    assert.match(r.respuestas[0], /gancho entero \(unos 10 kg\)\. ¿Cuántos ganchos querés\?/, texto);
  }
  assert.deepEqual(anotado(await decir('2 ganchos de puro cerdo')), ['2 ganchos Puro cerdo']);
});

test('los demás nombres repetidos del catálogo quedan en un solo corte', async () => {
  const nombres = ['Molleja', 'Mollejas', 'Riñon', 'Riñones', 'Chinchu', 'Chinchulin', 'Salchicha', 'Salchichas',
    'Churrasquito', 'Churrasquito 1°', 'Ahumada', 'Puro', 'Chorizo Puro Cerdo', 'Veina'];
  const catalogo = conProductos(nombres.map(mk));
  const grupos = {
    Molleja: ['molleja', 'mollejas'], Riñon: ['riñon', 'riñones'], Chinchulin: ['chinchu', 'chinchulines'],
    Salchicha: ['salchicha', 'salchichas', 'salchicha fresca'], Churrasquito: ['churrasquito'],
    Ahumada: ['ahumada', 'panceta ahumada'], 'Chorizo Puro Cerdo': ['puro', 'puro cerdo', 'chorizo puro cerdo'],
    'Salchicha Viena': ['viena', 'veina', 'salchicha viena', 'salchichas de viena'],
  };
  const precios = Object.keys(grupos).map((corte) => ({ corte, precioKg: 1000 }));
  const decir = (texto) => responder({ canal: 'web', estado: 'menu', texto, ahora: MARTES_9 }, { cortes: catalogo, precios, llm: null });
  for (const [principal, otros] of Object.entries(grupos)) {
    assert.equal(catalogo.filter((x) => x.nombre === principal).length, 1, principal);
    for (const nombre of otros) {
      const r = await decir(`cuanto sale ${nombre}`);
      assert.ok(r.respuestas[0].includes(`• ${principal}:`), `${nombre}: ${r.respuestas[0]}`);
      assert.equal(r.respuestas[0].split('•').length, 2, nombre);
    }
  }
  for (const repetido of ['Mollejas', 'Riñones', 'Chinchu', 'Salchichas', 'Churrasquito 1°', 'Puro', 'Veina', 'Puro cerdo', 'Panceta ahumada', 'Salchicha fresca']) {
    assert.ok(!catalogo.some((x) => x.nombre === repetido), repetido);
  }
});

test('la salchicha viena no se confunde con la fresca', async () => {
  const catalogo = conProductos(['Salchicha', 'Veina'].map(mk));
  const pedir = (texto) => responder({ canal: 'web', estado: 'menu', texto, ahora: MARTES_9 }, { cortes: catalogo, llm: null });
  assert.deepEqual(anotado(await pedir('6 kg de salchicha viena')), ['6 kg Salchicha Viena']);
  assert.deepEqual(anotado(await pedir('6 kg de salchicha')), ['6 kg Salchicha']);
});

test('la salchicha viena se vende por paquete de unos 4 kg', async () => {
  const catalogo = conProductos(['Salchicha', 'Veina'].map(mk));
  const pedir = (texto) => responder({ canal: 'web', estado: 'menu', texto, ahora: MARTES_9 }, { cortes: catalogo, llm: null });
  for (const texto of ['2 salchicha viena', '2 paquetes de salchicha viena', '2 paquetes de viena']) {
    const r = await pedir(texto);
    assert.deepEqual(anotado(r), ['2 paquetes Salchicha Viena'], texto);
    assert.equal(r.pendiente.kg, 8);
  }
  assert.deepEqual(anotado(await pedir('un paquete de viena')), ['1 paquete Salchicha Viena']);
  assert.match((await pedir('6 kg de carre, 3 kg de viena')).respuestas[0], /por paquete, de unos 4 kg/);
});
