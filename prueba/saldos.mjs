// Saldos iniciales de punta a punta, con 180 personas inventadas: revisar, corregir, copiar, arrancar, mirar cada pantalla,
// deshacer, y volver desde la copia. Necesita el emulador y la página de prueba andando.
// Uso: NODE_PATH=$(npm root -g) node prueba/saldos.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, hoy, CLAVE } from './datos.mjs';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { copiar, volver } from '../scripts/copia.mjs';
import { crearConsultas } from '../functions/src/consultasAsistente.js';
import { iguales } from '../src/utils/copiaDatos.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const U = process.env.REPARTO || 'http://localhost:5173';
await cargar();
const db = getFirestore();
const dia = (n) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const norm = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ficha = (nombre, proveedor, mas = {}) => ({ nombre, nombreNormalizado: norm(nombre), activo: true, roles: { proveedor, cliente: !proveedor }, alias: [], ...mas });

// Datos: 150 clientes con deuda anotada, repartos sin cobrar, 30 proveedores con saldo y boletas.
const TIPOS = ['Carnicería', 'Almacén', 'Parrilla', 'Fiambrería', 'Rotisería']; const APODOS = ['Norte', 'Sol', 'Río', 'Ceibo', 'Luna', 'Roble', 'Puente', 'Faro', 'Cerro', 'Lago'];
let lote = db.batch(); let n = 0;
const poner = async (ruta, d) => { lote.set(db.doc(ruta), d); n += 1; if (n % 400 === 0) { await lote.commit(); lote = db.batch(); } };
for (let i = 0; i < 150; i++) {
  const nombre = `${TIPOS[i % 5]} ${APODOS[Math.floor(i / 5) % 10]} ${100 + i}`;
  await poner(`contactos/k${i}`, ficha(nombre, false));
  await poner(`deudaPersonas/d${i}`, { nombre, createdAt: new Date() });
  await poner(`deudaMovimientos/m${i}`, { personaId: `d${i}`, tipo: 'suma', monto: 1000 * (i + 1), fecha: dia(-5 - (i % 90)), descripcion: '', createdAt: new Date() });
}
await poner('deudaPersonas/suelto', { nombre: 'Rulo del Fondo', createdAt: new Date() });
await poner('deudaMovimientos/suelto', { personaId: 'suelto', tipo: 'suma', monto: 7000, fecha: dia(-3), createdAt: new Date() });
await poner('repartos/r1', { date: dia(-4), clientes: [{ clientName: 'Carnicería Ana', billAmount: 90000, paymentAmount: 40000 }] });
const mercaderia = [];
for (let i = 0; i < 30; i++) {
  const nombre = `Frigorífico Inventado ${10 + i}`;
  await poner(`contactos/v${i}`, ficha(nombre, true));
  await poner(`clientBalances/b${i}`, { clientName: nombre, contactoId: `v${i}`, date: dia(-6), finalBalance: i % 3 ? -10000 * (i + 1) : 5000, boletas: [], createdAt: new Date() });
  mercaderia.push({ id: `ent${i}`, proveedor: nombre, proveedorId: `v${i}`, dia: 'Lunes', timestamp: `${dia(-4)}T12:00:00.000Z`, cortes: [{ corte: 'Carré', kg: 10, precioKg: 5000 }] });
}
await poner('gestion_semanal/pasada', { fechaInicio: `${dia(-5)}T12:00:00.000Z`, fechaCierre: `${dia(-1)}T12:00:00.000Z`, cerrada: true, mercaderia, embutidos: [], gastos: [], empleados: [], adelantos: [], clientesCuenta: [] });
await poner('gestion_semanal/actual', { fechaInicio: `${hoy}T11:00:00.000Z`, cerrada: false, mercaderia: [], embutidos: [], gastos: [], empleados: [], adelantos: [], clientesCuenta: [] });
await lote.commit();
const COLS = ['contactos', 'deudaPersonas', 'deudaMovimientos', 'clientBalances', 'repartos', 'gestion_semanal', 'config'];
const foto = async () => Object.fromEntries(Object.entries((await copiar(db)).docs).filter(([r]) => COLS.includes(r.split('/')[0])));
const antes = await foto();
const completa = await copiar(db);

const nav = await chromium.launch();
const c = await nav.newContext({ locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', viewport: { width: 1366, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
const p = await c.newPage(); p.setDefaultTimeout(8000);
const errores = []; p.on('pageerror', (e) => errores.push(e.message));
await p.goto(`${U}/saldos-iniciales`); await p.getByPlaceholder('Usuario').fill('gerente'); await p.getByPlaceholder('Clave').fill(CLAVE);
await p.getByRole('button', { name: 'Ingresar', exact: true }).click();
const SALIDA = process.env.FOTOS || '/tmp';
let mal = 0;
const paso = async (t, f) => { try { await f(); console.log('✓', t); } catch (e) { mal++; console.log('✗', t, '\n   ', e.message.slice(0, 700)); await p.screenshot({ path: `/tmp/saldos-falla-${mal}.png`, fullPage: true }); } };
const ver = (t) => p.getByText(t, { exact: false }).filter({ visible: true }).first().waitFor();
const buscar = (t) => p.getByRole('searchbox', { name: 'Buscar por nombre' }).fill(t);
const grupo = (t) => p.getByRole('group', { name: 'Qué cuentas ver' }).getByRole('button', { name: new RegExp(`^${t}`) }).click();
const filtro = (t) => p.locator('.gx-chips:not(.si-grupos)').getByRole('button', { name: new RegExp(`^${t}`) }).click();
const quien = async (nombre) => (await crearConsultas({ db }).quien_debe({ nombre })).deudores[0]?.total || 0;

await paso('arma la lista solo cuando se pide, de a 25, y no cambia nada', async () => {
  await p.locator('input[type=date]').fill(hoy);
  await p.getByRole('button', { name: 'Generar la lista' }).click(); await ver('1–25 de 152 cuentas'); await grupo('Todos'); await ver('1–25 de 182 cuentas');
  assert.equal(await p.locator('tbody tr').count(), 25);
  await p.screenshot({ path: `${SALIDA}/1-lista.png` });
  assert.ok(iguales(await foto(), antes));
});
await paso('filtra, busca y corrige', async () => {
  await filtro('A pagar'); await ver('de 30 cuentas');
  await grupo('Clientes'); await filtro('Solo repartos sin cobrar'); await p.getByText('Carnicería Ana').filter({ visible: true }).first().waitFor(); assert.equal(await p.locator('tbody tr').count(), 1);
  await filtro('Todos'); await grupo('Todos');
  await buscar('norte 100'); await p.getByLabel('Carnicería Norte 100: saldo inicial').fill('250.000,50'); await p.keyboard.press('Enter');
  await ver('Restablecer'); assert.ok(await p.getByLabel('Carnicería Norte 100: revisado').isChecked());
  await buscar('rulo'); await p.getByRole('button', { name: 'Sin contacto' }).click(); await ver('No tiene ficha'); await p.screenshot({ path: `${SALIDA}/2-dudoso.png` });
  await p.getByRole('button', { name: 'Es otro nombre de…' }).click(); await p.getByPlaceholder(/otro nombre o teléfono/).fill('Carnicería Ana'); await p.getByRole('button', { name: /^Carnicería Ana/ }).click();
  await ver('quedaron en una sola fila'); await buscar('ana');
  await p.locator('tr', { hasText: 'Carnicería Ana' }).getByText('57.000,00').first().waitFor();
  await buscar(''); await p.getByRole('button', { name: '+ Agregar una cuenta' }).click(); await p.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Parrilla Nueva'); await p.getByRole('button', { name: 'Agregar', exact: true }).click();
  await p.getByLabel('Parrilla Nueva: saldo inicial').fill('12000'); await p.keyboard.press('Enter');
});
await paso('guarda lo corregido: se sigue desde otra compu', async () => {
  await p.waitForTimeout(700); await p.reload(); await p.getByRole('button', { name: 'Continuar la revisión' }).click(); await ver('de 152 cuentas');
  await buscar('norte 100'); assert.equal(await p.getByLabel('Carnicería Norte 100: saldo inicial').inputValue(), '250.000,5'); await buscar('');
});
await paso('elige varias y las pone en $0 sin tocar proveedores ni cuentas; deshacer las devuelve', async () => {
  const borrador = async () => (await db.doc('saldos_arranque/borrador').get()).data().correcciones;
  const justoAntes = await foto();
  const barra = p.getByRole('group', { name: 'Cambiar varias a la vez' });
  await buscar('almacen'); await barra.getByRole('button', { name: 'Seleccionar las 30 de esta lista' }).click(); await barra.getByText('Selección: 30 clientes').waitFor();
  await p.getByLabel('Seleccionar a Almacén Norte 101').uncheck(); await barra.getByText('Selección: 29 clientes').waitFor();
  await buscar(''); await barra.getByText('fuera del filtro').waitFor({ state: 'detached' });
  await barra.getByRole('button', { name: 'Agregar las 152 de esta lista' }).click(); await barra.getByText('Selección: 152 clientes').waitFor();
  await p.screenshot({ path: `${SALIDA}/6-varias.png` });
  await barra.getByRole('button', { name: 'Poner en $0' }).click(); await barra.getByText('¿Poner en $0 a 152 clientes?').waitFor(); await p.screenshot({ path: `${SALIDA}/7-varias-confirmar.png` });
  await barra.getByRole('button', { name: 'Sí, poner en $0' }).click(); await ver('152 cuentas en $0.'); await p.screenshot({ path: `${SALIDA}/8-varias-hecho.png` });
  await p.waitForTimeout(700); const b = await borrador();
  assert.equal(Object.values(b).filter((x) => x.monto === 0).length, 152); assert.ok(Object.keys(b).every((k) => !/^c:v\d/.test(k)));
  assert.ok(iguales(await foto(), justoAntes));
  await grupo('Proveedores'); await ver('de 30 cuentas'); assert.equal(await barra.getByText('Selección').count(), 0);
  await p.getByRole('button', { name: 'Deshacer', exact: true }).click(); await ver('Deshecho.'); await grupo('Clientes');
  await buscar('norte 100'); assert.equal(await p.getByLabel('Carnicería Norte 100: saldo inicial').inputValue(), '250.000,5'); await buscar('');
  await p.waitForTimeout(700); assert.equal(Object.values(await borrador()).filter((x) => x.monto === 0).length, 0);
});
let copia; let previo;
await paso('no deja arrancar sin la copia', async () => {
  assert.ok(await p.getByRole('button', { name: 'Aplicar saldos iniciales' }).isDisabled());
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Descargar copia' }).click()]);
  await ver('Descargada:'); copia = JSON.parse(readFileSync(await d.path(), 'utf8')); previo = await foto();
  const r = await volver(db, copia, {}); assert.deepEqual([r.distintos, r.faltan], [[], []]);
});
await paso('si algo cambió mientras tanto, avisa y no arranca', async () => {
  await db.doc('deudaMovimientos/justo').set({ personaId: 'd3', tipo: 'resta', monto: 500, fecha: dia(-1), createdAt: new Date() });
  await p.getByRole('button', { name: 'Aplicar saldos iniciales' }).click(); await p.getByRole('button', { name: 'Sí, aplicar' }).click();
  await ver('No se aplicaron'); assert.equal((await db.doc('config/arranque').get()).exists, false);
  await p.getByRole('button', { name: 'Descargar copia' }).click(); await ver('Descargada:'); previo = await foto();
});
await paso('arranca todo junto, sin cambiar nada de lo anterior', async () => {
  await p.screenshot({ path: `${SALIDA}/3-arrancar.png`, fullPage: true });
  await p.getByRole('button', { name: 'Aplicar saldos iniciales' }).click(); await p.getByRole('button', { name: 'Sí, aplicar' }).click();
  await p.getByRole('heading', { name: /Saldos iniciales vigentes/ }).waitFor({ timeout: 40000 }); await p.screenshot({ path: `${SALIDA}/4-arrancado.png` });
  const ahora = await foto(); Object.entries(previo).forEach(([r, d]) => assert.ok(iguales(ahora[r], d), `cambió ${r}`));
});
await paso('cada pantalla muestra lo nuevo', async () => {
  assert.equal(await quien('Norte 100'), 250000.5); assert.equal(await quien('Carnicería Ana'), 57000); assert.equal(await quien('Parrilla Nueva'), 12000);
  await p.goto(`${U}/gestion-deudas`); await p.getByPlaceholder(/Buscar/).fill('norte 100'); await ver('250.000,50'); await p.getByText('Carnicería Norte 100').filter({ visible: true }).first().click(); await ver('Saldo inicial'); await ver('Cierre del saldo anterior');
  await p.screenshot({ path: `${SALIDA}/5-deudas.png` });
  await p.goto(`${U}/hoy`); await p.locator('[data-ir="hoy-deudores"]').getByText('Carnicería Ana').first().waitFor();
  await p.goto(`${U}/contactos`); await p.getByPlaceholder(/Buscar/).first().fill('Inventado 11'); await p.locator('tr', { hasText: 'Inventado 11' }).getByText('70.000').waitFor();
  await p.goto(`${U}/saldo-proveedores`); await p.locator('#clientName').fill('Frigorífico Inventado 11'); await ver('Saldo histórico con'); assert.equal(await p.locator('.form-check-input[readonly]').count(), 1);
  await ver('70.000,00');
});
await paso('deshacer deja todo como antes, y respeta lo cargado después', async () => {
  await db.doc('deudaMovimientos/despues').set({ personaId: 'd0', tipo: 'resta', monto: 100, fecha: hoy, createdAt: new Date() });
  await p.goto(`${U}/saldos-iniciales`); await p.getByRole('button', { name: 'Anular los saldos iniciales' }).click(); await p.getByRole('button', { name: 'Sí, anular' }).click(); await ver('Se anularon los saldos');
  const ahora = await foto(); assert.ok(ahora['deudaMovimientos/despues']); delete ahora['deudaMovimientos/despues'];
  assert.ok(iguales(ahora, previo));
});
await paso('todos en $0 también se puede', async () => {
  await p.getByRole('button', { name: 'Continuar la revisión' }).click(); 
  for (const g of ['Clientes', 'Proveedores']) {
    await grupo(g); await p.getByLabel(/^Seleccionar todas las de esta lista/).check(); await p.getByRole('button', { name: 'Poner en $0', exact: true }).click(); await p.getByRole('button', { name: 'Sí, poner en $0' }).click(); await ver('en $0.');
  }
  await p.getByRole('button', { name: 'Descargar copia' }).click(); await ver('Descargada:'); await p.getByRole('button', { name: 'Aplicar saldos iniciales' }).click(); await p.getByRole('button', { name: 'Sí, aplicar' }).click();
  await p.getByRole('heading', { name: /Saldos iniciales vigentes/ }).waitFor({ timeout: 40000 });
  const r = await crearConsultas({ db }).quien_debe({}); assert.equal(r.cantidad, 0, JSON.stringify(r).slice(0, 300));
});
await paso('la copia completa devuelve lo borrado y lo cambiado', async () => {
  await db.doc('clientBalances/b1').delete(); await db.doc('deudaPersonas/d1').set({ nombre: 'Roto' });
  const r = await volver(db, completa, { solo: ['clientBalances', 'deudaPersonas'], escribir: true }); assert.deepEqual([r.faltan, r.distintos], [['clientBalances/b1'], ['deudaPersonas/d1']]);
  const ahora = await foto(); ['clientBalances/b1', 'deudaPersonas/d1'].forEach((x) => assert.ok(iguales(ahora[x], antes[x]), x));
});
console.log(errores.length ? `Errores de página: ${errores.join(' · ')}` : 'Sin errores de página'); console.log(mal || errores.length ? `${mal} con problemas` : 'Todo bien');
await nav.close(); process.exit(mal || errores.length ? 1 : 0);
