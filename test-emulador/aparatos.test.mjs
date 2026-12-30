// Prueba el registro de aparatos del equipo contra la base del emulador. No sale ningún mail. Uso: npm run test:cuentas
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../functions/src/aparatos.js';
import { permisosDe } from '../functions/src/equipo.js';
import { db } from '../functions/src/datos.js';

const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36';
const auth = (uid, hora) => ({ uid, token: { email: `${uid}@ejemplo.com`, email_verified: true, auth_time: hora, firebase: { sign_in_provider: 'password' } } });
const pedir = (fn, uid, hora, data, ip = '181.10.20.30') => fn.run({ auth: auth(uid, hora), data, rawRequest: { headers: { 'user-agent': WINDOWS, 'x-forwarded-for': `9.9.9.9, ${ip}` } } });
const codigo = (n) => String(n).padStart(32, 'a');
const deQuien = async (uid) => (await db.collection('equipo_aparatos').where('mail', '==', `${uid}@ejemplo.com`).get()).docs.map((d) => ({ id: d.id, ...d.data() }));

before(async () => {
  for (const c of ['equipo_aparatos', 'equipo_sesiones']) await db.recursiveDelete(db.collection(c));
  for (const [u, permisos] of [['jefa', ['gerente']], ['juan', ['kilos']], ['pepe', ['kilos']]]) await db.doc(`equipo/${u}@ejemplo.com`).set({ nombre: u, activo: true, permisos });
});

test('hasta anotar el ingreso, las funciones no contestan; después sí', async () => {
  await assert.rejects(permisosDe({ auth: auth('juan', 1) }), { code: 'permission-denied' });
  await pedir(f.aparatoRegistrar, 'juan', 1, { codigo: codigo(1) });
  assert.deepEqual((await permisosDe({ auth: auth('juan', 1) })).permisos, ['kilos']);
  const [a] = await deQuien('juan');
  assert.equal(a.aparato, 'Chrome en Windows');
  assert.equal(a.ip, '181.10.20.30');
  assert.equal(a.aviso, 'emulador');
  assert.ok(!JSON.stringify(a).includes(codigo(1)), 'el código del aparato no se guarda');
});
test('mismo aparato: no avisa de nuevo, ni con otro ingreso ni con dos pestañas a la vez', async () => {
  await Promise.all([1, 2, 2, 3].map((h) => pedir(f.aparatoRegistrar, 'juan', h, { codigo: codigo(1) })));
  const l = await deQuien('juan');
  assert.equal(l.length, 1);
  assert.equal(l[0].avisoIntentos, 1);
});
test('de incógnito en la misma conexión: queda anotado pero no repite el mail; desde otra conexión sí avisa', async () => {
  const [a] = await deQuien('juan');
  await db.doc(`equipo_aparatos/${a.id}`).update({ aviso: 'enviado' });
  await pedir(f.aparatoRegistrar, 'juan', 4, { codigo: codigo(2) });
  await pedir(f.aparatoRegistrar, 'juan', 5, { codigo: codigo(3) }, '200.1.2.3');
  assert.deepEqual((await deQuien('juan')).map((x) => x.aviso).sort(), ['emulador', 'enviado', 'repetido']);
});
test('quien no es del equipo no se registra', async () => {
  await assert.rejects(pedir(f.aparatoRegistrar, 'nadie', 1, { codigo: codigo(1) }), { code: 'permission-denied' });
  await assert.rejects(pedir(f.aparatoRegistrar, 'juan', 1, { codigo: 'x' }), { code: 'invalid-argument' });
});
test('cerrar: solo un gerente; corta esa sesión y no otra, no se reabre sola, y al volver a entrar avisa', async () => {
  await pedir(f.aparatoRegistrar, 'jefa', 1, { codigo: codigo(9) });
  await pedir(f.aparatoRegistrar, 'pepe', 1, { codigo: codigo(1) });
  await pedir(f.aparatoRegistrar, 'pepe', 2, { codigo: codigo(2) });
  const { aparato: id } = await pedir(f.aparatoRegistrar, 'pepe', 1, { codigo: codigo(1) });
  await assert.rejects(pedir(f.equipoCerrarAparato, 'pepe', 1, { id }), { code: 'permission-denied' });
  await pedir(f.equipoCerrarAparato, 'jefa', 1, { id });
  await assert.rejects(permisosDe({ auth: auth('pepe', 1) }), { code: 'permission-denied' });
  await assert.rejects(pedir(f.aparatoRegistrar, 'pepe', 1, { codigo: codigo(1) }), { code: 'permission-denied', details: { cerrada: true } });
  await permisosDe({ auth: auth('pepe', 2) });
  await pedir(f.aparatoRegistrar, 'pepe', 3, { codigo: codigo(1) });
  const a = (await deQuien('pepe')).find((x) => x.id === id);
  assert.equal(a.estado, 'abierto');
  assert.equal(a.avisoIntentos, 1); // empezó de nuevo: un aviso nuevo
  assert.ok(a.desde >= a.cerradoEn);
});
test('si el mail falla queda anotado y no se rompe nada', async () => {
  const [a] = await deQuien('pepe');
  await f.avisar(a.id, a, { enviar: async () => { throw new Error('535 clave mal'); } });
  assert.equal((await db.doc(`equipo_aparatos/${a.id}`).get()).data().aviso, 'fallo');
});
test('la lista: solo gerente, de a 10 sin repetir ni saltear, con buscador y filtros', async () => {
  for (let i = 0; i < 23; i += 1) await db.doc(`equipo_aparatos/${String(i).padStart(40, '0')}`).set({ mail: 'x@ejemplo.com', nombre: 'Equis', aparato: i % 2 ? 'Safari en iPhone' : 'Chrome en Mac', lugar: '', ultima: 1000 + Math.floor(i / 4), desde: 1, estado: i < 3 ? 'cerrado' : 'abierto', aviso: 'enviado' });
  await assert.rejects(pedir(f.equipoAparatos, 'juan', 1, {}), { code: 'permission-denied' });
  const total = (await db.collection('equipo_aparatos').get()).size;
  const recorrer = async (filtro) => {
    const ids = []; let cursor = null;
    do { const r = await pedir(f.equipoAparatos, 'jefa', 1, { ...filtro, cursor }); assert.ok(r.items.length <= 10); ids.push(...r.items.map((x) => x.id)); cursor = r.siguiente; } while (cursor);
    assert.equal(new Set(ids).size, ids.length);
    return ids.length;
  };
  assert.equal(await recorrer({}), total);
  assert.equal(await recorrer({ mail: 'x@ejemplo.com' }), 23);
  assert.equal(await recorrer({ mail: 'x@ejemplo.com', estado: 'cerrado' }), 3);
  assert.equal(await recorrer({ q: 'iphone' }), 11);
  const uno = await pedir(f.equipoAparatos, 'jefa', 1, { id: '0'.repeat(40) });
  assert.equal(uno.items.length, 1);
  assert.ok(!('ip' in uno.items[0]));
});
