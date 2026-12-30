// Prueba las cuentas de clientes contra la base y el login del emulador, de punta a punta (datos inventados).
// Uso: npm run test:cuentas
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { getAuth } from '../functions/node_modules/firebase-admin/lib/esm/auth/index.js';
import * as f from '../functions/src/cuentasClientes.js';
import { db } from '../functions/src/datos.js';

const pedir = (fn, uid, data, extra = {}) => fn.run({
  data, auth: uid ? { uid, token: { email: `${uid}@ejemplo.com`, email_verified: true, auth_time: 1, firebase: { sign_in_provider: 'google.com' }, ...extra } } : undefined,
});
const comoGerente = (fn, data) => pedir(fn, 'jefe', data);
const datos = (local, telefono) => ({ nombre: 'Ana Prueba', local, direccion: 'Calle Falsa 123', telefono });
const hoy = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

before(async () => {
  for (const uid of ['ana', 'beto']) await getAuth().createUser({ uid, email: `${uid}@ejemplo.com`, emailVerified: true });
  await getAuth().createUser({ uid: 'sinmail', email: 'sinmail@ejemplo.com', emailVerified: false });
  await db.doc('equipo/jefe@ejemplo.com').set({ activo: true, permisos: ['gerente'] });
  for (const uid of ['jefe', 'operario']) await db.doc(`equipo_sesiones/${uid}_1`).set({ abierta: true });
  await db.doc('equipo/operario@ejemplo.com').set({ activo: true, permisos: ['kilos'] });
  await db.doc('contactos/cA').set({ nombre: 'Carnicería Ana', roles: { cliente: true }, contacto: { telefono: '11 5555-1234' } });
  await db.doc('contactos/cB').set({ nombre: 'Parrilla Beto', roles: { cliente: true }, contacto: { telefono: '11 5555-9999' } });
  await db.doc('contactos/prov').set({ nombre: 'Proveedor', roles: { proveedor: true } });
  for (const c of ['cA', 'cB']) {
    for (let i = 0; i < 23; i += 1) {
      // Varios con la misma fecha, para probar que la paginación no repite ni saltea.
      await db.doc(`pedidos/${c}_${String(i).padStart(2, '0')}`).set({ clienteId: c, fecha: `2026-11-${String(1 + Math.floor(i / 4)).padStart(2, '0')}`, estado: 'entregado', notas: 'interno', renglones: [{ id: 'x', texto: `${i} kg bondiola de ${c}` }] });
    }
    await db.doc(`boletas_venta/${c}_1`).set({ clienteId: c, clienteNombre: c, fecha: hoy, total: 1000, renglones: [{ producto: 'Bondiola', kg: 2, precioKg: 500, costo: 1 }], factura: { id: 'f' } });
    await db.doc(`boletas_venta/${c}_2`).set({ clienteId: c, clienteNombre: c, fecha: hoy, total: 700, anulada: true, renglones: [] });
  }
});

test('sin sesión, anónimo o sin registrarse: nada', async () => {
  await assert.rejects(pedir(f.clienteMiCuenta, null, {}), { code: 'unauthenticated' });
  await assert.rejects(pedir(f.clienteMiCuenta, 'x', {}, { firebase: { sign_in_provider: 'anonymous' } }), { code: 'permission-denied' });
  assert.deepEqual(await pedir(f.clienteMiCuenta, 'ana', {}), { registrada: false });
  await assert.rejects(pedir(f.clientePedidos, 'ana', {}), { code: 'failed-precondition' });
});

test('registrado sin vincular: no ve datos, y no puede elegir su ficha', async () => {
  await pedir(f.clienteRegistrar, 'ana', { ...datos('Lo de Ana', '11 5555-1234'), estado: 'vinculada', clienteId: 'cB' });
  await pedir(f.clienteRegistrar, 'beto', datos('Beto', '11 5555-9999'));
  const c = await pedir(f.clienteMiCuenta, 'ana', {});
  assert.equal(c.estado, 'pendiente');
  assert.equal(c.resumen, undefined);
  for (const fn of [f.clientePedidos, f.clienteComprobantes]) await assert.rejects(pedir(fn, 'ana', { clienteId: 'cA' }), { code: 'permission-denied' });
  await assert.rejects(pedir(f.clienteComprobante, 'ana', { id: 'cA_1' }), { code: 'permission-denied' });
});

test('solo un gerente lista y vincula', async () => {
  for (const uid of ['ana', 'operario']) {
    await assert.rejects(pedir(f.clienteCuentasListar, uid, {}), { code: 'permission-denied' });
    await assert.rejects(pedir(f.clienteCuentaSugerencias, uid, { uid: 'ana' }), { code: 'permission-denied' });
    await assert.rejects(pedir(f.clienteCuentaActualizar, uid, { uid: 'ana', accion: 'vincular', clienteId: 'cA' }), { code: 'permission-denied' });
  }
  const l = await comoGerente(f.clienteCuentasListar, { estado: 'pendiente', limite: 1 });
  assert.equal(l.items.length, 1);
  const l2 = await comoGerente(f.clienteCuentasListar, { estado: 'pendiente', limite: 1, cursor: l.siguiente });
  assert.notEqual(l2.items[0].uid, l.items[0].uid);
  assert.equal(l2.siguiente, null);
  assert.deepEqual((await comoGerente(f.clienteCuentasListar, { buscar: '55551234' })).items.map((x) => x.uid), ['ana']);
  const s = await comoGerente(f.clienteCuentaSugerencias, { uid: 'ana' });
  assert.equal(s.sugeridos[0].id, 'cA');
  assert.equal(s.sugeridos[0].mismoTel, true);
  assert.deepEqual((await comoGerente(f.clienteCuentaSugerencias, { uid: 'ana', buscar: 'parri' })).sugeridos.map((x) => x.id), ['cB']);
});

test('no se vincula a una ficha que no es de cliente ni con el mail sin confirmar', async () => {
  await assert.rejects(comoGerente(f.clienteCuentaActualizar, { uid: 'ana', accion: 'vincular', clienteId: 'prov' }), { code: 'invalid-argument' });
  await pedir(f.clienteRegistrar, 'sinmail', datos('Otro', '11 4444-0000'), { email_verified: false });
  await assert.rejects(comoGerente(f.clienteCuentaActualizar, { uid: 'sinmail', accion: 'vincular', clienteId: 'cA' }), { code: 'failed-precondition' });
  assert.equal((await db.doc('clientes_cuentas/sinmail').get()).data().estado, 'pendiente');
});

test('vinculado: ve lo suyo, completo y de a páginas, y nada de otro', async () => {
  await comoGerente(f.clienteCuentaActualizar, { uid: 'ana', accion: 'vincular', clienteId: 'cA' });
  await comoGerente(f.clienteCuentaActualizar, { uid: 'beto', accion: 'vincular', clienteId: 'cB' });
  const c = await pedir(f.clienteMiCuenta, 'ana', {});
  assert.deepEqual(c.resumen, { pedidosEnCurso: 0, comprobantesDelMes: 1, compradoDelMes: 1000 });
  const ids = []; let cursor = null;
  do { const r = await pedir(f.clientePedidos, 'ana', { cursor, clienteId: 'cB' }); ids.push(...r.items.map((x) => x.id)); cursor = r.siguiente; } while (cursor);
  assert.equal(ids.length, 23);
  assert.equal(new Set(ids).size, 23);
  assert.ok(ids.every((i) => i.startsWith('cA_')));
  const b = await pedir(f.clientePedidos, 'ana', { buscar: '7 kg', estado: 'entregado', desde: '2026-11-01', hasta: '2026-11-30' });
  assert.deepEqual(b.items.map((x) => x.id).sort(), ['cA_07', 'cA_17']);
  assert.ok((await pedir(f.clienteComprobantes, 'ana', {})).items.every((x) => x.id.startsWith('cA_')));
  await assert.rejects(pedir(f.clienteComprobante, 'ana', { id: 'cB_1' }), { code: 'not-found' });
  assert.equal(JSON.stringify(await pedir(f.clienteComprobante, 'ana', { id: 'cA_1' })).includes('costo'), false);
  // Volver a registrarse no cambia el vínculo.
  await pedir(f.clienteRegistrar, 'ana', { ...datos('Lo de Ana', '11 5555-1234'), clienteId: 'cB' });
  assert.equal((await db.doc('clientes_cuentas/ana').get()).data().clienteId, 'cA');
});

test('seguimiento: solo su pedido, solo en vivo, sin datos del chofer, y se corta al entregar', async () => {
  const pedido = { fecha: hoy, estado: 'armado', repartoId: 'r1', renglones: ['5 kg paleta'] };
  await db.doc('pedidos/segA').set({ ...pedido, clienteId: 'cA' });
  await db.doc('pedidos/segB').set({ ...pedido, clienteId: 'cB' });
  await db.doc('chofer_ubicaciones/r1').set({ lat: -34.65784, lng: -58.50361, activo: true, ts: new Date(), chofer: 'x@y.com', nombre: 'Chofer' });
  const r = await pedir(f.clienteSeguimiento, 'ana', { id: 'segA' });
  assert.deepEqual(Object.keys(r.ubicacion).sort(), ['hora', 'lat', 'lng']);
  assert.equal(r.ubicacion.lat, -34.658);
  assert.equal((await pedir(f.clientePedidos, 'ana', { limite: 1 })).items[0].seSigue, true);
  await assert.rejects(pedir(f.clienteSeguimiento, 'ana', { id: 'segB' }), { code: 'not-found' });
  await db.doc('chofer_ubicaciones/r1').update({ ts: new Date(Date.now() - 6 * 60_000) });
  assert.equal((await pedir(f.clienteSeguimiento, 'ana', { id: 'segA' })).ubicacion, null);
  await db.doc('chofer_ubicaciones/r1').update({ ts: new Date() });
  await db.doc('pedidos/segA').update({ entrega: { estado: 'entregado' } });
  assert.deepEqual(await pedir(f.clienteSeguimiento, 'ana', { id: 'segA' }), { estado: 'entregado', ubicacion: null });
  assert.deepEqual((await pedir(f.clientePedidos, 'ana', { estado: 'armado' })).items, []);
  await db.doc('pedidos/segA').delete();
});

test('chat: el pedido queda a nombre de su cliente y con origen web', async () => {
  let r;
  for (const texto of ['1', '10 kg de bondiola', 'si', '1', 'si']) {
    r = await pedir(f.clienteChat, 'ana', { texto });
  }
  const nuevos = (await db.collection('pedidos').where('cuentaUid', '==', 'ana').get()).docs.map((d) => d.data());
  assert.ok(nuevos.length >= 1);
  assert.ok(nuevos.every((p) => p.clienteId === 'cA' && p.origen === 'web'));
});

test('repetir un pedido: los renglones tal cual, desde el menú, arman el pedido', async () => {
  const r = await pedir(f.clienteChat, 'ana', { texto: '10 kg Bondiola\n5 kg Pechito' });
  assert.equal(r.estado, 'completar');
  assert.match(r.respuestas.join(' '), /Bondiola[\s\S]*Pechito/);
  assert.equal((await pedir(f.clienteChat, 'ana', { texto: 'menú' })).estado, 'menu');
  assert.equal((await pedir(f.clienteMiCuenta, 'ana', {})).chatEstado, 'menu');
});

test('comprobante al chat: a las cuentas de ese cliente, una sola vez, y solo quien factura', async () => {
  await db.doc('equipo/factura@ejemplo.com').set({ activo: true, permisos: ['facturar'] });
  await db.doc('equipo_sesiones/factura_1').set({ abierta: true });
  const mandar = (data, uid = 'factura') => pedir(f.comprobanteAlChat, uid, data);
  const enChat = async (uid) => (await pedir(f.clienteMiCuenta, uid, {})).historial.filter((m) => m.comprobanteId);
  for (const uid of ['ana', 'operario']) await assert.rejects(mandar({ boletaId: 'cA_1', enviar: true }, uid), { code: 'permission-denied' });
  const antes = await mandar({ boletaId: 'cA_1', enviar: false });
  assert.deepEqual([antes.cuentas, antes.enviado, antes.whatsapp.numero], [[{ nombre: 'Ana Prueba', local: 'Lo de Ana' }], null, '5491155551234']);
  assert.match(antes.whatsapp.texto, /te dejamos un comprobante/i);
  assert.equal((await enChat('ana')).length, 0);
  const dos = await Promise.all([mandar({ boletaId: 'cA_1', enviar: true }), mandar({ boletaId: 'cA_1', enviar: true })]);
  assert.deepEqual(dos.map((r) => [r.ok, r.cuentas]), [[true, 1], [true, 1]]);
  assert.deepEqual((await enChat('ana')).map((m) => m.comprobanteId), ['cA_1']);
  assert.equal((await enChat('beto')).length, 0);
  assert.ok((await mandar({ boletaId: 'cA_1', enviar: false })).enviado);
  await mandar({ boletaId: 'cA_1', enviar: true, reenviar: true });
  assert.equal((await enChat('ana')).length, 2);
  await pedir(f.clienteChat, 'ana', { texto: 'menú' });
  assert.equal((await enChat('ana')).length, 2); // seguir charlando no lo borra
  await db.doc('boletas_venta/suelta').set({ clienteId: null, fecha: hoy, total: 1 });
  await db.doc('boletas_venta/cC_1').set({ clienteId: 'cC', fecha: hoy, total: 1 });
  for (const boletaId of ['cA_2', 'suelta', 'cC_1']) await assert.rejects(mandar({ boletaId, enviar: true }), { code: 'failed-precondition' });
  await db.doc('contactos/cC').set({ nombre: 'Sin cuenta', roles: { cliente: true }, contacto: { telefono: '11 5555-7777' } });
  const sin = await mandar({ boletaId: 'cC_1', enviar: false });
  assert.deepEqual(sin.cuentas, []);
  assert.match(sin.whatsapp.texto, /Creá tu cuenta/);
});

test('desvincular o bloquear corta el acceso y borra la charla', async () => {
  await comoGerente(f.clienteCuentaActualizar, { uid: 'ana', accion: 'desvincular' });
  await assert.rejects(pedir(f.clientePedidos, 'ana', {}), { code: 'permission-denied' });
  assert.deepEqual((await pedir(f.clienteMiCuenta, 'ana', {})).historial, []);
  await comoGerente(f.clienteCuentaActualizar, { uid: 'beto', accion: 'bloquear' });
  for (const [fn, d] of [[f.clientePedidos, {}], [f.clienteChat, { texto: 'hola' }]]) await assert.rejects(pedir(fn, 'beto', d), { code: 'permission-denied' });
  assert.deepEqual(await pedir(f.clienteMiCuenta, 'beto', {}), { registrada: true, estado: 'bloqueada', local: 'Beto' });
});

test('confirmar el mail: apagado se entra directo; prendido, no se sigue sin confirmarlo', async () => {
  const sin = { email_verified: false };
  await getAuth().createUser({ uid: 'nuevo', email: 'nuevo@ejemplo.com' });
  for (const uid of ['ana', 'operario']) await assert.rejects(pedir(f.clienteCuentasAjustes, uid, { validarMail: true }), { code: 'permission-denied' });
  assert.deepEqual(await comoGerente(f.clienteCuentasAjustes, {}), { validarMail: false });
  assert.deepEqual(await pedir(f.clienteMiCuenta, 'nuevo', {}, sin), { registrada: false });
  assert.equal((await pedir(f.clienteMiCuenta, 'sinmail', {}, sin)).estado, 'pendiente');

  assert.deepEqual(await comoGerente(f.clienteCuentasAjustes, { validarMail: true }), { validarMail: true });
  assert.deepEqual(await pedir(f.clienteMiCuenta, 'nuevo', {}, sin), { registrada: false, faltaMail: true });
  assert.deepEqual(await pedir(f.clienteMiCuenta, 'sinmail', {}, sin), { registrada: true, faltaMail: true });
  await assert.rejects(pedir(f.clienteRegistrar, 'nuevo', datos('Nuevo', '11 4444-0001'), sin), { code: 'failed-precondition' });
  const vincular = { uid: 'sinmail', accion: 'vincular', clienteId: 'cA' };
  await assert.rejects(comoGerente(f.clienteCuentaActualizar, { ...vincular, comprobado: true }), { code: 'failed-precondition' });
  assert.deepEqual(await pedir(f.clienteMiCuenta, 'nuevo', {}), { registrada: false }); // confirmó: sigue

  // Apagado: vincula solo un gerente que diga que ya lo comprobó, y recién ahí ve datos.
  await comoGerente(f.clienteCuentasAjustes, { validarMail: false });
  await assert.rejects(pedir(f.clientePedidos, 'sinmail', {}, sin), { code: 'permission-denied' });
  await assert.rejects(comoGerente(f.clienteCuentaActualizar, vincular), { code: 'failed-precondition' });
  await comoGerente(f.clienteCuentaActualizar, { ...vincular, comprobado: true });
  assert.ok((await pedir(f.clientePedidos, 'sinmail', {}, sin)).items.length);
});
