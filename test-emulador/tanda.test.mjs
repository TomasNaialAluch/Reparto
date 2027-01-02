// Mensajes seguidos de WhatsApp contra la base del emulador: que dos avisos a la vez no contesten los dos.
// Uso: npm run test:tanda
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { atenderTanda } from '../functions/src/tandaWhatsApp.js';
import { cargarCatalogo, db } from '../functions/src/datos.js';
import * as repo from '../functions/src/repoWhatsApp.js';

const esperar = (ms) => new Promise((r) => { setTimeout(r, ms); });
let n = 0;
const mundo = () => {
  const enviados = [];
  const aviso = (de, texto, id = `t${n += 1}`) => atenderTanda(de, [{ id, de, nombre: 'Prueba', numeroId: '123', texto, media: null, hora: 0 }], {
    ...repo, catalogo: cargarCatalogo, llm: null, duenio: `d${n += 1}`, reloj: Date.now, esperar, enviar: async (e) => { enviados.push(e.texto); },
  });
  return { enviados, aviso };
};

// La base recién arrancada tarda varios segundos en la primera escritura.
before(() => db.doc('pruebas/arranque').set({ listo: true }));

test('cinco avisos a la vez: contesta uno solo, con todo', async () => {
  const { enviados, aviso } = mundo();
  const de = '5491155550001';
  const r = await Promise.all(['2 carre', '3 bondiola', '4 pechito', '5 ribs', '6 paleta'].map((x) => aviso(de, x)));
  assert.equal(r.filter((x) => x === 'atendido').length, 1);
  assert.equal(r.filter((x) => x === 'sumado').length, 4);
  assert.equal(enviados.length, 1);
  for (const x of ['2 Carr', '3 Bondiola', '4 Pechito', '5 Ribs', '6 Paleta']) assert.ok(enviados[0].includes(x), `${x}: ${enviados[0]}`);
  assert.equal((await db.doc(`pedidos_tandas/${de}`).get()).exists, false);
});

test('el mismo aviso repetido no se contesta dos veces', async () => {
  const { enviados, aviso } = mundo();
  const de = '5491155550002';
  assert.deepEqual((await Promise.all([aviso(de, '2 carre', 'igual'), aviso(de, '2 carre', 'igual')])).sort(), ['atendido', 'enCurso']);
  assert.equal(await aviso(de, '2 carre', 'igual'), 'repetido');
  assert.equal(enviados.length, 1);
});

test('lo que no se entiende queda en Respuestas y después en la hoja del día', async () => {
  await db.doc('pedidos_config/bot').set({ enlaceChat: true });
  const { enviados, aviso } = mundo();
  const de = '5491155550003';
  await Promise.all([aviso(de, 'mnd 3 d eso'), aviso(de, '5 d lo otro')]);
  const abiertos = () => db.collection('pedidos_mensajes').where('estado', '==', 'nuevo').get();
  assert.equal((await abiertos()).size, 1);
  await Promise.all([aviso(de, 't dije 3 d eso'), aviso(de, '7 d aquello')]);
  assert.equal(enviados.length, 2);
  assert.equal((await abiertos()).size, 0);
  const pedidos = (await db.collection('pedidos').where('telefono', '==', de).get()).docs.map((d) => d.data());
  assert.equal(pedidos.length, 1);
  assert.ok(pedidos[0].renglones.some((x) => x.texto === '7 d aquello'));
});

test('sabe si el número ya tiene cuenta, aunque lo haya escrito distinto', async () => {
  await db.doc('clientes_cuentas/u1').set({ telefono: '011 15-5555-0009', clienteId: null });
  assert.equal(await repo.tieneCuenta({ clienteId: null, telefono: '5491155550009' }), true);
  assert.equal(await repo.tieneCuenta({ clienteId: 'otro', telefono: '5491155550008' }), false);
});

test('los datos que manda después se suman al presupuesto ya anotado', async () => {
  const { enviados, aviso } = mundo();
  const de = '5491155550004';
  await aviso(de, 'cotizame 200 kg de bondiola');
  await aviso(de, 'Juan, parrilla El Ejemplo, Morón');
  assert.equal(enviados.length, 2);
  const pedidos = (await db.collection('pedidos').where('telefono', '==', de).get()).docs.map((d) => d.data());
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].etiqueta, 'presupuesto');
  assert.deepEqual(pedidos[0].renglones.map((r) => r.texto), ['⚠ Pide presupuesto', 'Cantidad: unos 200 kg', 'cotizame 200 kg de bondiola', 'Sus datos: Juan, parrilla El Ejemplo, Morón']);
});
