import test from 'node:test';
import assert from 'node:assert/strict';
import { validarEnvio } from '../src/enviarBoleta.js';
import { exigirPermiso } from '../src/equipo.js';
import { enviarImagen, subirImagen } from '../src/whatsappMeta.js';

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(200, 1)]).toString('base64');

test('validarEnvio: teléfono normalizado sin "+" y PNG válido', () => {
  const { para, datos } = validarEnvio({ telefono: '011 15 4567-8901', imagen: `data:image/png;base64,${PNG}` });
  assert.equal(para, '5491145678901');
  assert.ok(datos.length > 100);
});

test('validarEnvio rechaza teléfono malo, imagen vacía y archivos que no son PNG', () => {
  assert.throws(() => validarEnvio({ telefono: '123', imagen: PNG }), /teléfono/);
  assert.throws(() => validarEnvio({ telefono: '1145678901', imagen: '' }), /imagen/);
  assert.throws(() => validarEnvio({ telefono: '1145678901', imagen: Buffer.alloc(300, 2).toString('base64') }), /PNG/);
});

test('subirImagen y enviarImagen hablan con Meta y no mandan nada si falla', async () => {
  const llamadas = [];
  const pedir = async (url, op) => { llamadas.push({ url, op }); return { ok: true, json: async () => ({ id: 'm1' }) }; };
  const id = await subirImagen({ token: 't', numeroId: '9', datos: Buffer.alloc(10), pedir });
  assert.equal(id, 'm1');
  assert.match(llamadas[0].url, /\/9\/media$/);
  await enviarImagen({ token: 't', numeroId: '9', para: '5491145678901', mediaId: id, texto: 'Hola', pedir });
  const cuerpo = JSON.parse(llamadas[1].op.body);
  assert.equal(cuerpo.type, 'image');
  assert.equal(cuerpo.image.id, 'm1');
  const malo = async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 131047 } }) });
  await assert.rejects(() => enviarImagen({ token: 't', numeroId: '9', para: '1', mediaId: 'x', pedir: malo }), (e) => e.codigoMeta === 131047);
});

test('mandar comprobantes: gerente o quien factura; nadie más', async () => {
  const pedido = (email, extra = {}) => ({ auth: { token: { email, email_verified: true, firebase: { sign_in_provider: 'password' }, ...extra } } });
  const con = (ficha) => ({ lista: ['jefe@prueba.com'], leerSesion: async () => true, leerFicha: async () => ficha });
  assert.equal(await exigirPermiso(pedido('a@prueba.com'), 'facturar', con({ activo: true, permisos: ['facturar'] })), 'a@prueba.com');
  assert.equal(await exigirPermiso(pedido('b@prueba.com'), 'facturar', con({ activo: true, permisos: ['gerente'] })), 'b@prueba.com');
  assert.equal(await exigirPermiso(pedido('jefe@prueba.com', { firebase: { sign_in_provider: 'google.com' } }), 'facturar', con(null)), 'jefe@prueba.com');
  await assert.rejects(exigirPermiso(pedido('c@prueba.com'), 'facturar', con({ activo: true, permisos: ['kilos'] })), /permiso/);
  await assert.rejects(exigirPermiso(pedido('d@prueba.com'), 'facturar', con({ activo: false, permisos: ['facturar'] })), /permiso/);
  await assert.rejects(exigirPermiso(pedido('e@prueba.com'), 'facturar', con(null)), /permiso/);
  await assert.rejects(exigirPermiso({ auth: { token: { firebase: { sign_in_provider: 'anonymous' } } } }, 'facturar', con(null)), /permiso/);
  await assert.rejects(exigirPermiso({}, 'facturar', con(null)), /sesión/);
});
