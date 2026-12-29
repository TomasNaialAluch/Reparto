// Prueba las reglas de la base en el emulador (con mails de mentira, no los reales).
// Uso: npm run test:reglas
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

const MAILS = ["'equipo@prueba.com'", "'otro@prueba.com'"].join(', ');
const reglas = (n) => readFileSync(new URL(`../reglas/${n}.plantilla`, import.meta.url), 'utf8').replace('__CORREOS__', MAILS);
let env;
const google = (email, extra = {}) => env.authenticatedContext('u-' + email, { email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...extra }).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-reglas',
    firestore: { rules: reglas('firestore'), host: '127.0.0.1', port: 8080 },
    storage: { rules: reglas('storage'), host: '127.0.0.1', port: 9199 },
  });
  await env.withSecurityRulesDisabled(async (c) => {
    await c.firestore().doc('contactos/c1').set({ nombre: 'X' });
    await c.firestore().doc('asistente_acciones/a1').set({ x: 1 });
  });
});
after(() => env.cleanup());

test('sin sesión: nada', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(db.doc('contactos/c1').get());
  await assertFails(db.doc('contactos/c2').set({ a: 1 }));
});
test('ingreso anónimo: nada (leer ni escribir)', async () => {
  const db = env.authenticatedContext('anon', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  await assertFails(db.doc('contactos/c1').get());
  await assertFails(db.doc('contactos/c1').delete());
  await assertFails(db.doc('acceso/prueba').get());
});
test('cuenta de Google que no está en la lista: nada', async () => {
  const db = google('intruso@prueba.com');
  await assertFails(db.doc('contactos/c1').get());
  await assertFails(db.doc('acceso/prueba').get());
});
test('mail de la lista pero sin verificar: nada', async () => {
  const db = env.authenticatedContext('x', { email: 'equipo@prueba.com', email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore();
  await assertFails(db.doc('contactos/c1').get());
});
test('mail de la lista por otro medio (clave): nada', async () => {
  const db = env.authenticatedContext('x', { email: 'equipo@prueba.com', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
  await assertFails(db.doc('contactos/c1').get());
});
test('equipo: lee y escribe (también con mayúsculas en el mail)', async () => {
  const db = google('Equipo@Prueba.com');
  await assertSucceeds(db.doc('contactos/c1').get());
  await assertSucceeds(db.doc('contactos/c3').set({ nombre: 'Y' }));
  await assertSucceeds(db.doc('acceso/prueba').get());
  await assertSucceeds(db.collection('pedidos_repartos').doc('r').collection('sub').doc('s').set({ a: 1 }));
});
test('colecciones del asistente: ni el equipo desde el navegador', async () => {
  const db = google('equipo@prueba.com');
  await assertFails(db.doc('asistente_acciones/a1').get());
  await assertFails(db.doc('asistente_acciones/a2').set({ a: 1 }));
  await assertFails(db.doc('asistente_consumo/2026-12').get());
});
test('archivos: solo el equipo lee, nadie escribe', async () => {
  const ok = env.authenticatedContext('e', { email: 'equipo@prueba.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } }).storage();
  const anon = env.authenticatedContext('a', { firebase: { sign_in_provider: 'anonymous' } }).storage();
  await env.withSecurityRulesDisabled(async (c) => { await c.storage().ref('comprobantes/c1/a.txt').putString('hola'); });
  await assertSucceeds(ok.ref('comprobantes/c1/a.txt').getDownloadURL().catch((e) => { if (String(e).includes('object-not-found')) return 'ok'; throw e; }));
  await assertFails(anon.ref('comprobantes/c1/a.txt').getDownloadURL());
  await assertFails(ok.ref('comprobantes/c1/b.txt').putString('x'));
  await assertFails(ok.ref('otra/cosa.txt').getDownloadURL());
});
