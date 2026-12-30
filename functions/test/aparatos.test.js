import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarAviso, describirAparato, ipDe, ubicar } from '../src/aparatos.js';
import { enviarCorreo, leerCasilla, plantillaCorreo } from '../src/correo.js';

const req = (x) => ({ headers: { 'x-forwarded-for': x } });
test('la conexión: vale la última dirección, que la pone Google; las inventadas no', () => {
  assert.equal(ipDe(req('1.1.1.1, 181.10.20.30')), '181.10.20.30');
  assert.equal(ipDe(req('181.10.20.30, 10.0.0.1')), '');
  assert.equal(ipDe(req('cualquier cosa')), '');
  assert.equal(ipDe(req('127.0.0.1')), '');
  assert.equal(ipDe(undefined), '');
});
test('reconoce compu y celulares', () => {
  assert.equal(describirAparato('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'), 'Chrome en Windows');
  assert.equal(describirAparato('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0'), 'Edge en Windows');
  assert.equal(describirAparato('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari en iPhone');
  assert.equal(describirAparato(''), 'No se pudo reconocer');
});
test('la zona: manda solo la dirección, prueba el segundo servicio, y si no contestan sigue', async () => {
  const pedidos = [];
  const si = await ubicar('181.10.20.30', { pedir: async (u) => { pedidos.push(u); if (pedidos.length === 1) throw new Error('caído'); return { ok: true, json: async () => ({ city: 'Lomas del Mirador', region: 'Buenos Aires', country: 'Argentina' }) }; } });
  assert.equal(si, 'Lomas del Mirador, Buenos Aires, Argentina');
  assert.equal(pedidos.length, 2);
  assert.ok(pedidos.every((u) => u.includes('181.10.20.30') && !u.includes('@')));
  assert.equal(await ubicar('181.10.20.30', { pedir: async () => { throw new Error('x'); } }), '');
  assert.equal(await ubicar('', { pedir: () => assert.fail('no tenía que pedir') }), '');
});
test('el mail dice cuenta, aparato, hora argentina y zona aproximada, y el botón solo abre la lista', () => {
  const m = armarAviso({ id: 'a'.repeat(40), mail: 'juan@equipo.latrinidad.invalid', nombre: '<b>Juan</b>', aparato: 'Chrome en Windows', app: 'Mi Reparto', lugar: '', ip: '181.10.20.30', desde: Date.parse('2026-12-30T12:05:00Z') });
  assert.match(m.texto, /30 de diciembre, 09:05 h/);
  assert.match(m.texto, /Zona aproximada: No se pudo saber/);
  assert.match(m.texto, /Cuenta: juan\n/);
  assert.ok(!m.html.includes('<b>Juan'));
  const links = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  assert.deepEqual(links, [`https://mireparto.web.app/equipo?aparato=${'a'.repeat(40)}`]);
});
test('el envío: sin casilla o en una compu no sale nada; si la casilla rechaza, tira error', async () => {
  const mail = { para: ['a@x.com'], asunto: 'x', ...plantillaCorreo({ titulo: 'x' }) };
  assert.deepEqual(leerCasilla(' avisos@gmail.com|abcd efgh ijkl mnop '), { usuario: 'avisos@gmail.com', clave: 'abcdefghijklmnop' });
  assert.equal(await enviarCorreo(mail, { secreto: 'sin-configurar', emulador: false, crear: () => assert.fail() }), 'sin-configurar');
  assert.equal(await enviarCorreo(mail, { secreto: 'a@x.com|b', emulador: true, crear: () => assert.fail() }), 'emulador');
  let salio;
  assert.equal(await enviarCorreo(mail, { secreto: 'a@x.com|b', emulador: false, crear: () => ({ sendMail: async (m) => { salio = m; } }) }), 'enviado');
  assert.deepEqual(salio.to, ['a@x.com']);
  await assert.rejects(enviarCorreo(mail, { secreto: 'a@x.com|b', emulador: false, crear: () => ({ sendMail: async () => { throw new Error('535'); } }) }));
});
