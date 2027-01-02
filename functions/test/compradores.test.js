// A quien no es cliente le contesta siempre el bot: sin teléfonos ni personas. Charlas inventadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ahoraAR, responder } from '../src/cerebro.js';
import { esReclamo, esVacunoOPollo, kilosDelTexto, TEXTOS_NUEVOS } from '../src/compradores.js';
import { normalizarNombre } from '../src/compartido/nombres.js';
import { conProductos } from '../src/productos.js';
import { pedidoParaHoy } from '../src/registroWeb.js';

const mk = (nombre, categoria = '') => ({ id: normalizarNombre(nombre), nombre, categoria, nombreNormalizado: normalizarNombre(nombre), alias: [] });
const cortes = conProductos([mk('Asado'), mk('Vacío'), mk('Pechuga'), mk('Bondiola'), mk('Carre')]);
const precios = [{ corte: 'Asado', precioKg: 9800, disponible: true }, { corte: 'Bondiola', precioKg: 7000, disponible: true }];
const AHORA = new Date('2026-11-17T12:00:00Z');
const contacto = { nombre: 'Prueba', telefono: '11 5555 0000' };

/** Manda los mensajes y devuelve { bot: [textos], anotado: [pedidos], fin }. */
export const charlar = async (mensajes, { canal = 'whatsapp', llm = null, config = {}, entrada = {} } = {}) => {
  let previa = { estado: 'menu' };
  const bot = [];
  const anotado = [];
  for (const texto of mensajes) {
    previa = await responder({ canal, estado: previa.estado, pendiente: previa.pendiente, texto, ahora: AHORA, identificado: false, ...entrada }, { cortes, precios, config, llm });
    bot.push(previa.respuestas.join('\n\n'));
    const p = pedidoParaHoy({ accion: previa.accion, texto, contacto, reloj: ahoraAR(AHORA), canal });
    if (p) anotado.push(p);
    if (process.env.VER) console.log(`> ${texto}\n${bot.at(-1).replace(/^/gm, '    ')}${p ? `\n    [Entrantes: ${p.renglones.join(' / ')}]` : ''}`);
  }
  if (process.env.VER) console.log('--------');
  return { bot, anotado, fin: previa };
};
const noSabe = async () => ({ respondible: false, respuesta: '' });

test('presupuesto grande: pide los datos en un mensaje y queda como presupuesto', async () => {
  const c = await charlar(['hola, quería un presupuesto', 'Soy Juan de la parrilla El Ejemplo, en Morón. Necesito 40 kg de bondiola y 60 kg de carre por semana']);
  assert.match(c.bot[0], /Tu nombre y el de tu negocio/);
  assert.equal(c.bot[1], TEXTOS_NUEVOS.presupuestoAnotado);
  assert.equal(c.anotado.length, 1);
  assert.equal(c.anotado[0].etiqueta, 'presupuesto');
  assert.ok(c.anotado[0].renglones.includes('Cantidad: unos 100 kg'));
  assert.match(c.anotado[0].renglones.join('\n'), /parrilla El Ejemplo, en Morón/);
  assert.equal(c.fin.estado, 'menu');
});

test('consulta grande de una: se anota enseguida y después se suman sus datos', async () => {
  const c = await charlar(['cotizame 200 kg de bondiola', 'Juan, parrilla El Ejemplo, Morón', 'gracias']);
  assert.match(c.bot[0], /Nos vamos a comunicar con vos[^]*tu nombre/);
  assert.equal(c.anotado.length, 2);
  assert.equal(c.anotado[1].completa, true);
  assert.equal(c.bot[1], TEXTOS_NUEVOS.datosAnotados);
  assert.equal(c.bot[2], '');
});

test('después de pedir presupuesto puede seguir con otra cosa', async () => {
  for (const t of ['cuánto sale la bondiola?', 'menú', '3', 'hola']) {
    const c = await charlar(['cotizame 200 kg de bondiola', t]);
    assert.equal(c.anotado.length, 1, t);
  }
  const tarde = await responder({ canal: 'whatsapp', estado: 'datos', pendiente: { desde: '2026-11-10T12:00:00Z' }, texto: 'quería saber de ustedes', ahora: AHORA }, { cortes });
  assert.notEqual(tarde.accion?.motivo, 'presupuesto');
});

test('presupuesto sin kilos: los pregunta una sola vez y no se pierde', async () => {
  const c = await charlar(['presupuesto', 'soy Ana, tengo un restaurante en Flores, quiero bondiola', 'no sé bien, depende la semana']);
  assert.equal(c.bot[1], TEXTOS_NUEVOS.pedirKilos);
  assert.equal(c.anotado.length, 1);
  assert.match(c.anotado[0].renglones.join('\n'), /restaurante en Flores[^]*depende la semana/);
});

test('compra chica: no se anota para contactar, y el mínimo se puede cambiar', async () => {
  const c = await charlar(['presupuesto', 'Ana, Flores, 10 kg de bondiola']);
  assert.match(c.bot[1], /desde 50 kg/);
  assert.equal(c.anotado.length, 0);
  const otro = await charlar(['presupuesto', 'Ana, Flores, 10 kg de bondiola'], { config: { minimoPresupuestoKg: 10 } });
  assert.equal(otro.anotado.length, 1);
});

test('precio por cantidad: da el precio y toma los datos', async () => {
  const c = await charlar(['qué precio me hacen por 150 kg de bondiola?']);
  assert.match(c.bot[0], /7\.000[^]*Nos vamos a comunicar/);
  assert.equal(c.anotado[0].etiqueta, 'presupuesto');
});

test('un pedido de verdad sigue siendo un pedido', async () => {
  const c = await charlar(['8 carre y 10 bondiolas', '1', '1', '1']);
  assert.equal(c.fin.accion.tipo, 'crearPedido');
});

test('vacuno y pollo: por cantidad', async () => {
  const c = await charlar(['quiero 2 asado', '8 carre y 2 vacio', '1']);
  assert.match(c.bot[0], /solo por cantidad/);
  assert.match(c.bot[1], /solo por cantidad[^]*Anoté:\n8/);
  assert.doesNotMatch(c.bot[1], /Vac[ií]o/);
  assert.equal(c.fin.estado, 'entrega');
  const suma = await charlar(['8 carre', 'y 3 kg de asado', '1']);
  assert.match(suma.bot[1], /solo por cantidad/);
  assert.deepEqual(suma.fin.pendiente.renglones, ['8 Carre']);
  assert.match((await charlar(['cuánto sale el asado?'])).bot[0], /9\.800[^]*solo por cantidad/);
  assert.match((await charlar(['80 kg de asado'])).bot[0], /Anoté/);
  assert.equal(esVacunoOPollo('Lomo de cerdo'), false);
  assert.equal(esVacunoOPollo('Matambrito'), false);
  assert.equal(esVacunoOPollo('Paleta', 'Vaca'), true);
});

test('pide una persona: le contesta el bot y no queda nadie esperando', async () => {
  for (const pedido of ['persona', 'quiero hablar con una persona', 'me pasas con un vendedor?', 'me das el teléfono del negocio?']) {
    const c = await charlar([pedido, 'hola']);
    assert.equal(c.anotado.length, 0);
    assert.match(c.bot[0], /te contesto yo|te contesto ahora/);
    assert.match(c.bot[1], /7\. Otra consulta/);
  }
  const conPedido = await charlar(['8 carre', 'persona', '1']);
  assert.equal(conPedido.bot[1], TEXTOS_NUEVOS.humanoConPedido);
  assert.equal(conPedido.fin.estado, 'entrega');
});

test('pregunta que no sabe: una respuesta y termina ahí', async () => {
  for (const llm of [null, noSabe]) {
    const c = await charlar(['hacen cursos de cocina?', 'bueno gracias'], { llm });
    assert.match(c.bot[0], /^Eso no lo sé contestar/);
    assert.match(c.bot[0], /\?chat=1/);
    assert.equal(c.bot[1], '');
    assert.equal(c.anotado.length, 0);
    assert.equal(c.fin.estado, 'menu');
  }
  assert.doesNotMatch((await charlar(['hacen cursos de cocina?'], { canal: 'web' })).bot[0], /chat=1/);
});

test('tiene un negocio y pregunta: se contesta y se lo invita a dejar los datos', async () => {
  const c = await charlar(['tengo una parrilla, hacen envíos?'], { llm: async () => ({ respondible: true, respuesta: 'Sí, hacemos envíos desde 50 kg.' }) });
  assert.match(c.bot[0], /^Sí, hacemos envíos[^]*"presupuesto"/);
  assert.match((await charlar(['tengo una carniceria y quiero comprarles'])).bot[0], /Contame todo en un mensaje/);
});

test('un reclamo queda anotado', async () => {
  const c = await charlar(['la bondiola vino mal']);
  assert.equal(c.anotado[0].renglones[0], '⚠ Tiene un reclamo');
  assert.equal(esReclamo('me faltó agregar 3 bondiolas'), false);
});

test('envío: queda anotado y no nombra a una persona', async () => {
  const c = await charlar(['20 carre', '1', '2', 'Av. Rivadavia 1234, Morón', 'hola']);
  assert.match(c.bot[3], /Nos vamos a comunicar con vos para confirmarte el día/);
  assert.equal(c.anotado.length, 1);
  assert.match(c.bot[4], /Somos/);
});

test('ninguna respuesta a quien no es cliente promete una persona ni pasa un teléfono', async () => {
  const charlas = [['hola', '1', '2', '3', '4', '5', '6', '7', 'menu', '8'], ['persona'], ['morcilla', 'persona', 'q', 'q', 'q', 'q'], ['8 carre', '7', '2', 'asdf'],
    ['20 carre', '1', '7', 'asdf', '2', 'x'], ['20 carre', '1', '1', '7', 'asdf'], ['que sean 7 bondiolas'], ['5 cosos raros'], ['precio de carre'], ['medio kilo de bondiola'], ['dame algo', '7', 'algo']];
  for (const canal of ['web', 'whatsapp']) {
    for (const mensajes of charlas) {
      const c = await charlar(mensajes, { canal, llm: noSabe });
      c.bot.forEach((t) => assert.doesNotMatch(t, /persona|wa\.me|\d{4}-\d{4}|opción 7/i, `${mensajes.join(' | ')} → ${t}`));
      assert.notEqual(c.fin.estado, 'humano');
    }
  }
});

test('si alguien del negocio está escribiendo desde el celular, el bot se sigue callando', async () => {
  const r = await responder({ canal: 'whatsapp', estado: 'humano', texto: '8 carre', ahora: AHORA }, { cortes });
  assert.deepEqual([r.respuestas, r.estado], [[], 'humano']);
});

test('los clientes con cuenta siguen pudiendo pedir una persona', async () => {
  for (const entrada of [{ identificado: true }, { conCuenta: true }]) {
    const c = await charlar(['7', 'persona'], { canal: 'web', llm: noSabe, entrada });
    assert.equal(c.fin.estado, 'humano');
  }
});

test('cuántos kilos son', () => {
  assert.equal(kilosDelTexto('1.500 kg'), 1500);
  assert.equal(kilosDelTexto('30 kilos 2 veces por semana'), 60);
  assert.equal(kilosDelTexto('una media res'), 100);
  assert.equal(kilosDelTexto('media tonelada'), 500);
  assert.equal(kilosDelTexto('2 medias reses'), 200);
  assert.equal(kilosDelTexto('hola'), null);
});
