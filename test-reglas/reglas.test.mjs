// Prueba las reglas de la base en el emulador (con mails de mentira, no los reales).
// Uso: npm run test:reglas
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

const MAILS = ["'equipo@prueba.com'", "'otro@prueba.com'"].join(', ');
const reglas = (n) => readFileSync(new URL(`../reglas/${n}.plantilla`, import.meta.url), 'utf8').replace('__CORREOS__', MAILS);
let env;
// El ingreso anotado y abierto (lo hace el servidor): una sesión por cada usuario de estas pruebas, con la misma hora.
const HORA = 1700000000;
const quien = (uid, token) => env.authenticatedContext(uid, { auth_time: HORA, ...token });
const google = (email, extra = {}) => quien('u-' + email, { email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...extra }).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-reglas',
    firestore: { rules: reglas('firestore'), host: '127.0.0.1', port: 8080 },
    storage: { rules: reglas('storage'), host: '127.0.0.1', port: 9199 },
  });
  await env.withSecurityRulesDisabled(async (c) => {
    const personas = ['equipo', 'otro', 'intruso', 'factura', 'operario', 'chofer', 'reparto2', 'mixto', 'jefe', 'bloqueado', 'nunca', 'jefenunca', 'jefesiempre', 'siempre', 'nadie'];
    const uids = [...personas.flatMap((p) => ['u-', 'p-', 's-'].map((x) => `${x}${p}@prueba.com`)), 'e', 'x', 'a', 'anon', 'u-cliente', 'u-Equipo@Prueba.com'];
    await Promise.all(uids.map((u) => c.firestore().doc(`equipo_sesiones/${u}_${HORA}`).set({ abierta: true })));
    await c.firestore().doc(`equipo_sesiones/u-equipo@prueba.com_2`).set({ abierta: false });
    await c.firestore().doc('equipo_aparatos/a1').set({ mail: 'equipo@prueba.com' });
    await c.firestore().doc('contactos/c1').set({ nombre: 'X' });
    await c.firestore().doc('asistente_acciones/a1').set({ x: 1 });
    await c.firestore().doc('facturacion_facturas/f1').set({ numero: 1 });
    await c.firestore().doc('proveedores/p1').set({ nombre: 'P' });
    await c.firestore().doc('pesadas/w1').set({ kg: 1 });
    await c.firestore().doc('cortes/bondiola').set({ nombre: 'Bondiola' });
    await c.firestore().doc('repartos/r1').set({ x: 1 });
    await c.firestore().doc('pedidos/p1').set({ x: 1 });
    const ficha = (permisos, extra = {}) => ({ activo: true, permisos, ...extra });
    await c.firestore().doc('equipo/factura@prueba.com').set(ficha(['facturar']));
    await c.firestore().doc('equipo/operario@prueba.com').set(ficha(['kilos']));
    await c.firestore().doc('equipo/chofer@prueba.com').set(ficha(['reparto']));
    await c.firestore().doc('equipo/reparto2@prueba.com').set(ficha(['chofer']));
    await c.firestore().doc('equipo/mixto@prueba.com').set(ficha(['kilos', 'chofer']));
    await c.firestore().doc('pedidos/p2').set({ cliente: 'Z', renglones: [{ id: 'r', texto: '10 Asado' }], boletaTotal: 1000, cobros: [{ id: 'a', monto: 100, medio: 'efectivo' }] });
    await c.firestore().doc('pedidos_recorridos/semana-2').set({ paradas: [] });
    await c.firestore().doc('equipo/jefe@prueba.com').set(ficha(['gerente']));
    await c.firestore().doc('equipo/bloqueado@prueba.com').set(ficha(['gerente'], { activo: false }));
    await c.firestore().doc('equipo/nunca@prueba.com').set(ficha(['kilos'], { horario: { desdeMin: 0, hastaMin: 1, dias: [] } }));
    const todoElDia = { desdeMin: 0, hastaMin: 1440, dias: [0, 1, 2, 3, 4, 5, 6] };
    await c.firestore().doc('equipo/jefenunca@prueba.com').set(ficha(['gerente'], { horario: { ...todoElDia, dias: [] } }));
    await c.firestore().doc('equipo/jefesiempre@prueba.com').set(ficha(['gerente'], { horario: todoElDia }));
    await c.firestore().doc('equipo/siempre@prueba.com').set(ficha(['kilos'], { horario: { desdeMin: 0, hastaMin: 1440, dias: [0, 1, 2, 3, 4, 5, 6] } }));
  });
});
after(() => env.cleanup());

test('sin sesión: nada', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(db.doc('contactos/c1').get());
  await assertFails(db.doc('contactos/c2').set({ a: 1 }));
});
test('ingreso anónimo: nada (leer ni escribir)', async () => {
  const db = quien('anon', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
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
  const db = quien('x', { email: 'equipo@prueba.com', email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore();
  await assertFails(db.doc('contactos/c1').get());
});
test('mail de la lista por otro medio (clave): nada', async () => {
  const db = quien('x', { email: 'equipo@prueba.com', email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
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
  const ok = quien('e', { email: 'equipo@prueba.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } }).storage();
  const anon = quien('a', { firebase: { sign_in_provider: 'anonymous' } }).storage();
  await env.withSecurityRulesDisabled(async (c) => { await c.storage().ref('comprobantes/c1/a.txt').putString('hola'); });
  await assertSucceeds(ok.ref('comprobantes/c1/a.txt').getDownloadURL().catch((e) => { if (String(e).includes('object-not-found')) return 'ok'; throw e; }));
  await assertFails(anon.ref('comprobantes/c1/a.txt').getDownloadURL());
  await assertFails(ok.ref('comprobantes/c1/b.txt').putString('x'));
  await assertFails(ok.ref('otra/cosa.txt').getDownloadURL());
});

const clave = (email, extra = {}) => quien('p-' + email, { email, email_verified: true, firebase: { sign_in_provider: 'password' }, ...extra }).firestore();

test('persona con permiso "facturar": factura, no ve proveedores ni escribe pesadas', async () => {
  const db = clave('factura@prueba.com');
  await assertSucceeds(db.doc('facturacion_facturas/f1').get());
  await assertSucceeds(db.doc('facturacion_facturas/f2').set({ numero: 2 }));
  await assertSucceeds(db.doc('contactos/c1').get());
  await assertFails(db.doc('contactos/c1').set({ nombre: 'cambio' }));
  await assertFails(db.doc('proveedores/p1').get());
  await assertFails(db.doc('pesadas/w1').get());
  await assertSucceeds(db.doc('acceso/prueba').get());
  await assertFails(db.doc('acceso/gerente').get());
});
test('cortes: los leen quien factura y quien carga kilos, nadie más, y solo un gerente los cambia', async () => {
  for (const quien of ['factura', 'operario']) {
    const db = clave(`${quien}@prueba.com`);
    await assertSucceeds(db.collection('cortes').get());
    await assertFails(db.doc('cortes/bondiola').update({ nombre: 'Otro' }));
  }
  await assertFails(clave('chofer@prueba.com').doc('cortes/bondiola').get()); // permiso "reparto"
  await assertFails(clave('reparto2@prueba.com').doc('cortes/bondiola').get()); // permiso "chofer"
  await assertSucceeds(clave('jefe@prueba.com').doc('cortes/bondiola').update({ nombre: 'Bondiola' }));
});
test('"reparto": en la Hoja del día ve los pedidos, sin cambiarlos, y no las deudas, la agenda ni las pesadas', async () => {
  const db = clave('chofer@prueba.com');
  await assertSucceeds(db.collection('pedidos').get());
  await assertFails(db.doc('pedidos/p1').update({ estado: 'entregado' }));
  for (const c of ['deudaPersonas', 'deudaMovimientos', 'clientBalances', 'agenda', 'gestion_semanal', 'pesadas']) await assertFails(db.collection(c).get());
});
test('quien factura no lee las listas de Mi Reparto ni los mensajes y pagos de clientes; el operario tampoco', async () => {
  for (const quien of ['factura', 'operario']) for (const c of ['repartos', 'pedidos_mensajes', 'pagos_recibidos']) await assertFails(clave(`${quien}@prueba.com`).collection(c).get());
});
test('operario ("kilos"): carga pesadas y anota pedidos, nada de facturación', async () => {
  const db = clave('operario@prueba.com');
  await assertSucceeds(db.doc('pesadas/w2').set({ kg: 3 }));
  await assertSucceeds(db.doc('pedidos/p1').update({ kilos: 3 }));
  await assertFails(db.doc('pedidos/p1').delete());
  await assertFails(db.doc('facturacion_facturas/f1').get());
});
test('chofer ("reparto"): ve y anota repartos, no pesadas ni facturas', async () => {
  const db = clave('chofer@prueba.com');
  await assertSucceeds(db.doc('repartos/r1').get());
  await assertSucceeds(db.doc('repartos/r1').update({ x: 2 }));
  await assertFails(db.doc('pesadas/w1').get());
  await assertFails(db.doc('facturacion_facturas/f1').get());
  await assertFails(db.doc('proveedores/p1').get());
});
test('gerente creado desde la página (ficha con "gerente"): todo, y maneja el equipo', async () => {
  const db = clave('jefe@prueba.com');
  await assertSucceeds(db.doc('proveedores/p1').get());
  await assertSucceeds(db.doc('equipo/nuevo@prueba.com').set({ activo: true, permisos: ['kilos'] }));
  await assertSucceeds(db.doc('acceso/gerente').get());
  await assertFails(db.doc('asistente_acciones/a1').get());
});
test('nadie se sube los permisos solo ni mira las fichas de otros', async () => {
  const db = clave('factura@prueba.com');
  await assertSucceeds(db.doc('equipo/factura@prueba.com').get());
  await assertFails(db.doc('equipo/jefe@prueba.com').get());
  await assertFails(db.doc('equipo/factura@prueba.com').update({ permisos: ['gerente'] }));
});
test('cuenta bloqueada: nada', async () => {
  const db = clave('bloqueado@prueba.com');
  await assertFails(db.doc('contactos/c1').get());
  await assertFails(db.doc('equipo/bloqueado@prueba.com').update({ activo: true }));
});
test('horario: fuera del horario no entra, dentro sí', async () => {
  await assertFails(clave('nunca@prueba.com').doc('pesadas/w1').get());
  await assertSucceeds(clave('siempre@prueba.com').doc('pesadas/w1').get());
});
test('sin ficha, aunque tenga cuenta de clave: nada', async () => {
  await assertFails(clave('desconocido@prueba.com').doc('contactos/c1').get());
});
test('archivos: gerente con ficha lee, operario no', async () => {
  const st = (email) => quien('s-' + email, { email, email_verified: true, firebase: { sign_in_provider: 'password' } }).storage();
  await assertSucceeds(st('jefe@prueba.com').ref('comprobantes/c1/a.txt').getDownloadURL());
  await assertSucceeds(st('jefesiempre@prueba.com').ref('comprobantes/c1/a.txt').getDownloadURL());
  await assertFails(st('jefenunca@prueba.com').ref('comprobantes/c1/a.txt').getDownloadURL());
  await assertFails(st('operario@prueba.com').ref('comprobantes/c1/a.txt').getDownloadURL());
});

const ubi = (mail, extra = {}) => ({ repartoId: 'r1', fecha: '2026-12-30', chofer: mail, nombre: 'Juan', lat: -34.6, lng: -58.4, precision: 10, velocidad: null, rumbo: null, activo: true, ts: new Date(), ...extra });

test('chofer ("chofer"): ve pedidos y recorridos, informa entregas y cobros, nada más', async () => {
  const db = clave('reparto2@prueba.com');
  await assertSucceeds(db.doc('pedidos/p2').get());
  await assertSucceeds(db.doc('pedidos_recorridos/semana-2').get());
  await assertFails(db.doc('contactos/c1').get()); // ni clientes ni precios
  await assertFails(db.doc('pesadas/w1').get());
  await assertFails(db.doc('repartos/r1').update({ x: 2 })); // no toca la lista de Mi Reparto
  await assertSucceeds(db.doc('pedidos/p2').update({ entrega: { estado: 'entregado', hora: 'x', por: 'reparto2@prueba.com' }, updatedAt: new Date() }));
  await assertSucceeds(db.doc('pedidos/p2').update({ entrega: { estado: 'por-entregar', hora: 'x', por: 'reparto2@prueba.com' } })); // deshacer
  await assertSucceeds(db.doc('pedidos/p2').update({ 'visita.llego': 'x', 'visita.por': 'reparto2@prueba.com' }));
  await assertFails(db.doc('pedidos/p2').update({ 'visita.llego': 'x', 'visita.por': 'otro@prueba.com' }));
  await assertFails(db.doc('pedidos/p2').update({ 'visita.otra': 'x', 'visita.por': 'reparto2@prueba.com' }));
  const cobros = [{ id: 'a', monto: 100, medio: 'efectivo' }, { id: 'b', monto: 900, medio: 'transferencia' }];
  await assertSucceeds(db.doc('pedidos/p2').update({ cobros }));
});
test('chofer: no carga mercadería ni cambia renglones, ni borra cobros, ni crea pedidos', async () => {
  const db = clave('reparto2@prueba.com');
  await assertFails(db.doc('pedidos/p2').update({ renglones: [{ id: 'r', texto: '99 Lomo', kg: '500' }] }));
  await assertFails(db.doc('pedidos/p2').update({ boletaTotal: 1 }));
  await assertFails(db.doc('pedidos/p2').update({ cobros: [] }));
  await assertFails(db.doc('pedidos/p2').update({ cobros: [{ id: 'a', monto: 1, medio: 'efectivo' }, { id: 'b', monto: 900, medio: 'transferencia' }] })); // cambiar un monto ya anotado
  await env.withSecurityRulesDisabled((c) => c.firestore().doc('pedidos/p4').set({ cobros: [{ id: 'a', monto: 5 }] }));
  await assertFails(db.doc('pedidos/p4').set({ entrega: { estado: 'entregado', por: 'reparto2@prueba.com' } })); // borrar el campo entero
  await assertFails(db.doc('pedidos/p2').update({ entrega: { estado: 'cualquiera' } }));
  await assertFails(db.doc('pedidos/p3').set({ cliente: 'Nuevo' }));
  await assertFails(db.doc('pedidos/p2').delete());
  await assertFails(db.doc('pesadas/w9').set({ kg: 1 }));
  await assertFails(db.doc('stock_real/asado').set({ kg: 1, por: 'reparto2@prueba.com' }));
});
test('chofer: la ubicación solo la escribe a su nombre y con los campos de siempre', async () => {
  const db = clave('reparto2@prueba.com');
  await assertSucceeds(db.doc('chofer_ubicaciones/r1').set(ubi('reparto2@prueba.com')));
  await assertSucceeds(db.doc('chofer_ubicaciones/r1').get());
  await assertFails(db.doc('chofer_ubicaciones/r1').set(ubi('otro@prueba.com')));
  await assertFails(db.doc('chofer_ubicaciones/r1').set(ubi('reparto2@prueba.com', { extra: 'x' })));
  await assertFails(db.doc('chofer_ubicaciones/r1').set(ubi('reparto2@prueba.com', { lat: 'norte' })));
});
test('operario no escribe entregas ni ubicación; el que maneja el reparto la ve', async () => {
  const op = clave('operario@prueba.com');
  await assertFails(op.doc('pedidos/p2').update({ entrega: { estado: 'entregado' } }));
  await assertFails(op.doc('pedidos/p2').update({ cobros: [] }));
  await assertFails(op.doc('pedidos/p2').update({ 'visita.llego': 'x', 'visita.por': 'operario@prueba.com' }));
  await assertFails(op.doc('pedidos/p2').update({ boletaTotal: 1 }));
  await assertSucceeds(op.doc('pedidos/p2').update({ renglones: [{ id: 'r', texto: '10 Asado', kg: '10', hecha: true }] }));
  await assertSucceeds(op.doc('cortes/asado').get());
  await assertFails(op.doc('cortes/asado').set({ nombre: 'x' }));
  await assertFails(clave('operario@prueba.com').doc('chofer_ubicaciones/r1').set(ubi('operario@prueba.com')));
  await assertFails(clave('operario@prueba.com').doc('chofer_ubicaciones/r1').get());
  await assertSucceeds(clave('chofer@prueba.com').doc('chofer_ubicaciones/r1').get()); // permiso "reparto"
  await assertSucceeds(clave('jefe@prueba.com').doc('chofer_ubicaciones/r1').get());
});
test('operario: cuenta el stock real (a su nombre); el historial no se edita', async () => {
  const db = clave('operario@prueba.com');
  const conteo = { corte: 'Asado', kg: 120.5, fecha: '2026-12-30', por: 'operario@prueba.com' };
  await assertSucceeds(db.doc('stock_conteos/c1').set(conteo));
  await assertSucceeds(db.doc('stock_real/asado').set(conteo));
  await assertSucceeds(db.doc('stock_real/asado').get());
  await assertFails(db.doc('stock_conteos/c2').set({ ...conteo, por: 'otro@prueba.com' }));
  await assertFails(db.doc('stock_conteos/c3').set({ ...conteo, kg: -5 }));
  await assertFails(db.doc('stock_conteos/c1').update({ kg: 1 }));
  await assertFails(db.doc('stock_conteos/c1').delete());
  await assertSucceeds(clave('jefe@prueba.com').doc('stock_conteos/c1').update({ nota: 'ok' }));
});
test('venta del operario: la manda a su nombre y sin boleta; revisarla es de un gerente', async () => {
  const op = clave('operario@prueba.com');
  const venta = (mas = {}, rev = {}) => ({
    fecha: '2027-01-01', cliente: 'Consumidor final', clienteId: null, renglones: [{ id: 'a', texto: 'Bondiola', kg: '12,5', hecha: true }], estado: 'armado', origen: 'operario', notas: '',
    revision: { estado: 'pendiente', por: 'operario@prueba.com', nombre: 'Op', en: new Date(), enviado: [{ texto: 'Bondiola', kg: '12,5' }], ...rev }, ...mas,
  });
  await assertSucceeds(op.doc('pedidos/v1').set(venta()));
  await assertFails(op.doc('pedidos/v2').set(venta({ boletaId: 'x' })));
  await assertFails(op.doc('pedidos/v2').set(venta({ origen: 'manual' })));
  await assertFails(op.doc('pedidos/v2').set(venta({ cobros: [] })));
  await assertFails(op.doc('pedidos/v2').set(venta({ renglones: [] })));
  await assertFails(op.doc('pedidos/v2').set(venta({}, { estado: 'aprobada' })));
  await assertFails(op.doc('pedidos/v2').set(venta({}, { por: 'otro@prueba.com' })));
  for (const quien of ['factura@prueba.com', 'chofer@prueba.com', 'reparto2@prueba.com']) await assertFails(clave(quien).doc('pedidos/v2').set(venta({}, { por: quien })));
  await assertFails(op.doc('pedidos/v1').update({ 'revision.estado': 'aprobada' }));
  await assertSucceeds(op.doc('pedidos/v1').update({ cargaOperario: { por: 'operario@prueba.com', nombre: 'Op', en: new Date(), pesos: {} } }));
  await assertFails(op.doc('pedidos/v1').update({ cargaOperario: { por: 'otro@prueba.com', nombre: 'Op', en: new Date(), pesos: {} } }));
  await assertFails(op.doc('pedidos/v1').delete());
  await assertSucceeds(clave('jefe@prueba.com').doc('pedidos/v1').update({ 'revision.estado': 'aprobada', boletaId: 'b', boletaTotal: 10 }));
});
test('persona con "kilos" y "chofer" tiene las dos cosas', async () => {
  const db = clave('mixto@prueba.com');
  await assertSucceeds(db.doc('pesadas/w1').get());
  await assertSucceeds(db.doc('pedidos/p2').update({ cobros: [{ id: 'a', monto: 100, medio: 'efectivo' }, { id: 'b', monto: 900, medio: 'transferencia' }, { id: 'z', monto: 1, medio: 'efectivo' }] }));
});

// ── Cuentas de clientes (página de La Trinidad): nunca tocan la base directo, ni vinculadas ni pendientes ──
test('cliente con cuenta (Google o clave, mail verificado): no lee ni escribe nada de la base', async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    await c.firestore().doc('clientes_cuentas/u-cliente').set({ estado: 'vinculada', clienteId: 'c1' });
    await c.firestore().doc('boletas_venta/b1').set({ clienteId: 'c1', total: 1 });
    await c.firestore().doc('pedidos_conversaciones/cuenta_u-cliente').set({ historial: [] });
  });
  for (const proveedor of ['google.com', 'password']) {
    const db = quien('u-cliente', { email: 'cliente@ejemplo.com', email_verified: true, firebase: { sign_in_provider: proveedor } }).firestore();
    for (const ruta of ['clientes_cuentas/u-cliente', 'pedidos/p1', 'boletas_venta/b1', 'contactos/c1', 'pedidos_conversaciones/cuenta_u-cliente', 'facturacion_facturas/f1']) {
      await assertFails(db.doc(ruta).get());
    }
    // Tampoco puede escribirse a sí mismo una cuenta vinculada ni cambiar de cliente.
    await assertFails(db.doc('clientes_cuentas/u-cliente').update({ clienteId: 'c2' }));
    await assertFails(db.doc('clientes_cuentas/u-nueva').set({ estado: 'vinculada', clienteId: 'c1' }));
    await assertFails(db.doc('pedidos/nuevo').set({ clienteId: 'c1', renglones: [] }));
  }
});
test('cuentas de clientes: solo un gerente las lee', async () => {
  await assertSucceeds(clave('jefe@prueba.com').doc('clientes_cuentas/u-cliente').get());
  await assertFails(clave('operario@prueba.com').doc('clientes_cuentas/u-cliente').get());
  await assertFails(clave('factura@prueba.com').doc('clientes_cuentas/u-cliente').get());
});

test('sin anotar el ingreso, o con la sesión cerrada por un gerente: nada', async () => {
  for (const auth_time of [1, 2]) {
    const t = { email: 'equipo@prueba.com', email_verified: true, auth_time, firebase: { sign_in_provider: 'google.com' } };
    const db = quien('u-equipo@prueba.com', t).firestore();
    await assertFails(db.doc('acceso/prueba').get());
    await assertFails(db.doc('contactos/c1').get());
    await assertFails(db.doc('contactos/c1').set({ a: 1 }));
    await assertFails(quien('u-equipo@prueba.com', t).storage().ref('comprobantes/c1/a.txt').getDownloadURL());
    // Ve solo cómo está la suya, y no se la puede abrir solo.
    await assertSucceeds(db.doc(`equipo_sesiones/u-equipo@prueba.com_${auth_time}`).get());
    await assertFails(db.doc(`equipo_sesiones/u-equipo@prueba.com_${auth_time}`).set({ abierta: true }));
    await assertFails(db.doc(`equipo_sesiones/u-otro@prueba.com_${HORA}`).get());
  }
});
test('el diseño del Inicio lo ven todos y lo cambia solo un gerente', async () => {
  for (const u of ['factura', 'chofer', 'operario']) {
    await assertSucceeds(clave(`${u}@prueba.com`).doc('config/homeLayout').get());
    await assertFails(clave(`${u}@prueba.com`).doc('config/homeLayout').set({ x: 1 }));
    await assertFails(clave(`${u}@prueba.com`).doc('config/otro').get());
  }
  await assertSucceeds(clave('jefe@prueba.com').doc('config/homeLayout').set({ x: 1 }));
});
test('sesiones y aparatos: ni un gerente los lee o escribe directo', async () => {
  const db = google('equipo@prueba.com');
  await assertSucceeds(db.doc('contactos/c1').get());
  await assertFails(db.collection('equipo_sesiones').get());
  await assertFails(db.doc('equipo_aparatos/a1').get());
  await assertFails(db.doc('equipo_aparatos/a1').delete());
  await assertFails(db.doc(`equipo_sesiones/u-equipo@prueba.com_${HORA}`).update({ abierta: true }));
});
test('monitor del negocio: el gerente manda; quien factura solo una boleta o publicidad; quien carga kilos mira', async () => {
  const persona = (mail) => quien('p-' + mail, { email: mail, email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
  const jefe = persona('jefe@prueba.com'); const kilos = persona('operario@prueba.com'); const factura = persona('factura@prueba.com');
  const chofer = persona('reparto2@prueba.com');
  await assertSucceeds(jefe.doc('pantallas/monitor').set({ modo: 'planta', vista: 'pedidos', fecha: '2026-12-30' }));
  await assertSucceeds(kilos.doc('pantallas/monitor').get());
  await assertFails(kilos.doc('pantallas/monitor').set({ modo: 'publicidad' }));
  await assertFails(factura.doc('pantallas/monitor').set({ modo: 'planta' }));
  await assertSucceeds(factura.doc('pantallas/monitor').set({ modo: 'boleta', factura: { filas: [] } }));
  await assertFails(chofer.doc('pantallas/monitor').get());
  await assertFails(env.unauthenticatedContext().firestore().doc('pantallas/monitor').get());
  const ahora = firebase.firestore.FieldValue.serverTimestamp;
  await assertSucceeds(kilos.doc('pantallas/presencia').set({ vistaEn: ahora() }));
  await assertFails(kilos.doc('pantallas/presencia').set({ vistaEn: new Date(2030, 1, 1) }));
  await assertFails(kilos.doc('pantallas/presencia').set({ vistaEn: ahora(), x: 1 }));
  await assertSucceeds(factura.doc('pantallas/presencia').get());
  await assertFails(factura.doc('pantallas/presencia').set({ vistaEn: ahora() }));
  await assertSucceeds(kilos.collection('pedidos_repartos').where('fecha', '==', '2026-12-30').get());
  await assertFails(kilos.doc('pedidos_repartos/r').set({ numero: 1 }));
});

test('publicidad del monitor: la lee el equipo; el clima y las noticias los escribe el servidor y sacar una, el gerente', async () => {
  await assertSucceeds(clave('jefe@prueba.com').doc('pantalla_publicidad/ocultas').set({ ids: ['a'] }));
  await assertSucceeds(clave('operario@prueba.com').doc('pantalla_publicidad/hoy').get());
  await assertFails(clave('operario@prueba.com').doc('pantalla_publicidad/ocultas').set({ ids: [] }));
  await assertFails(env.unauthenticatedContext().firestore().doc('pantalla_publicidad/hoy').get());
});
