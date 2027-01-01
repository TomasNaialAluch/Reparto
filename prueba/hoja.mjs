// La Hoja del Día de punta a punta, con datos de mentira: las 14 comprobaciones de README-ROADMAP-HOY.md.
// Necesita el emulador y la página de prueba andando. Uso: NODE_PATH=$(npm root -g) npm run prueba:hoja
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { cargar, hoy, CLAVE } from './datos.mjs';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const U = process.env.REPARTO || 'http://localhost:5173';
await cargar();
const db = getFirestore();
const leer = async (c) => (await db.collection(c).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const dia = (n) => new Date(Date.parse(`${hoy}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const corrido = (new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7;
const semana = (n, mercaderia, mas) => ({ fechaInicio: `${dia(-corrido + n)}T12:00:00.000Z`, mercaderia, embutidos: [], clientes: [], gastos: [], empleados: [], pagosProveedores: [], ...mas });
const entrada = (id, proveedor, cortes) => ({ id, dia: 'Lunes', proveedor, cortes: cortes.map(([corte, kg, precioKg]) => ({ corte, kg, precioKg })) });
await db.doc('contactos/p-sur').set({ nombre: 'Frigo Sur', nombreNormalizado: 'frigo sur', activo: true, roles: { cliente: false, proveedor: true } });
await db.doc('gestion_semanal/vieja').set(semana(-7, [entrada('e0', 'Frigo Sur', [['Bondiola', 100, 6000], ['Pechito', 50, 5000]])], { cerrada: true }));
await db.doc('gestion_semanal/actual').set(semana(0, [entrada('e1', 'Frigo Sur', [['Bondiola', 40, 6100]])], { cerrada: false }));
await db.doc('agenda/ayer').set({ fecha: dia(-1), texto: 'llamar al contador', hora: null, hecha: false, alarma: false, creada: new Date().toISOString() });

const n = await chromium.launch();
const contexto = { locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' };
const c = await n.newContext({ ...contexto, viewport: { width: 1366, height: 900 } });
const p = await c.newPage(); p.setDefaultTimeout(12000);
const errores = [];
const entrar = async (q, ruta) => {
  q.on('pageerror', (e) => errores.push(e.message));
  await q.goto(U + ruta); await q.getByPlaceholder('Usuario').fill('gerente'); await q.getByPlaceholder('Clave').fill(CLAVE);
  await q.getByRole('button', { name: 'Ingresar', exact: true }).click();
};
const hasta = async (f, que) => { for (let i = 0; i < 50; i++) { const r = await f(); if (r) return r; await p.waitForTimeout(200); } throw new Error(`no llegó: ${que || f}`); };
let mal = 0;
const paso = async (t, f) => {
  try { await f(); console.log('✓', t); } catch (e) { mal++; console.log('✗', t, '\n   ', e.message.slice(0, 600)); await p.screenshot({ path: `/tmp/hoja-falla-${mal}.png`, fullPage: true }); await p.keyboard.press('Escape'); }
};
const kilos = (x) => x.toLocaleString('es-AR', { maximumFractionDigits: 2 });
const tarjeta = (prov) => p.locator('.pesada-card').filter({ hasText: prov });
const abrir = async (prov) => { const t = tarjeta(prov); await p.waitForTimeout(900); /* que termine la animación de la otra */ if (!(await t.locator('.pesada-cuerpo').count())) await t.getByText(prov, { exact: true }).click(); await t.locator('.pesada-cuerpo').waitFor(); return t; };
const pesada = async (prov) => (await leer('pesadas')).find((x) => x.proveedor === prov);
const cargarKg = async (t, corte, kg) => {
  const campos = t.locator('.pesada-col-carga input'); const antes = (await leer('pesadas')).reduce((a, x) => a + x.pesadas.length, 0);
  if (corte) { await campos.nth(0).fill(corte); await campos.nth(0).press('Enter'); }
  await campos.nth(1).fill(kg); await campos.nth(1).press('Enter');
  await hasta(async () => (await leer('pesadas')).reduce((a, x) => a + x.pesadas.length, 0) === antes + 1, `${corte} ${kg}`);
};

await entrar(p, '/hoy'); await p.getByRole('button', { name: /▸ Pesadas/ }).click();

await paso('1. pesada con proveedor existente y con uno nuevo', async () => {
  await p.getByRole('button', { name: 'Nueva pesada' }).click();
  await p.getByPlaceholder('N° de remito').fill('R-77'); await p.getByPlaceholder('Buscar proveedor…').fill('sur'); await p.getByPlaceholder('Buscar proveedor…').press('Enter');
  const a = await hasta(() => pesada('Frigo Sur')); assert.equal(a.proveedorId, 'p-sur'); assert.equal(a.remito.numero, 'R-77');
  await p.getByRole('button', { name: 'Nueva pesada' }).click();
  await p.getByPlaceholder('Buscar proveedor…').fill('Campo Nuevo'); await p.getByRole('button', { name: /Crear proveedor/ }).click();
  const b = await hasta(() => pesada('Campo Nuevo')); const ficha = (await db.doc(`contactos/${b.proveedorId}`).get()).data(); assert.equal(ficha.roles.proveedor, true);
  await tarjeta('Campo Nuevo').locator('.pesada-cuerpo').waitFor();
});

await paso('2. kg con corte conocido, parcial, mal tipeado e inventado', async () => {
  const t = await abrir('Frigo Sur');
  await cargarKg(t, 'Bondiola', '20,5'); await cargarKg(t, '', '19,5'); await cargarKg(t, 'matam', '10'); await cargarKg(t, 'pechtio', '8'); await cargarKg(t, 'pechtio', '7'); await cargarKg(t, 'zarlanga', '3,25');
  const m = (await pesada('Frigo Sur')).pesadas.map((x) => [x.match, x.corte]);
  assert.deepEqual(m, [['exacto', 'Bondiola'], ['exacto', 'Bondiola'], ['parcial', 'Matambre'], ['dudoso', null], ['dudoso', null], ['nuevo', null]]);
});

await paso('3. los totales dan la suma a mano y los ⚠ se juntan', async () => {
  const filas = (await tarjeta('Frigo Sur').locator('table tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  const tiene = (...partes) => assert.ok(filas.some((f) => partes.every((x) => f.includes(x))), `${partes} en ${filas.join(' | ')}`);
  tiene('Bondiola', ' 2 ', kilos(40)); tiene('Matambre', kilos(10)); tiene('pechtio', '⚠', ' 2 ', kilos(15)); tiene('zarlanga', '⚠', '3,25'); tiene('Total', ' 6 ', '68,25');
  await tarjeta('Frigo Sur').getByText('⚠ 2 sin reconocer').waitFor();
});

await paso('9. no se cierra mientras se escribe; al sacar el mouse, sí', async () => {
  const t = await abrir('Frigo Sur'); await t.hover(); await t.locator('.pesada-col-carga input').nth(1).fill('5');
  await p.mouse.move(5, 5); await p.waitForTimeout(1500); assert.equal(await t.locator('.pesada-cuerpo').count(), 1, 'se cerró con kilos a medio escribir');
  await t.locator('.pesada-col-carga input').nth(1).fill(''); await t.hover(); await p.mouse.move(5, 5); await t.locator('.pesada-cuerpo').waitFor({ state: 'detached' });
  await p.waitForTimeout(900); const b = tarjeta('Campo Nuevo'); await b.getByText('Campo Nuevo', { exact: true }).click(); await p.waitForTimeout(1800);
  assert.equal(await b.locator('.pesada-cuerpo').count(), 1, 'la segunda de la fila se cierra sola al abrirla');
});

await paso('10. remito: total y por corte, diferencia, cerrar y reabrir', async () => {
  const t = await abrir('Frigo Sur'); await t.hover(); await t.getByRole('button', { name: 'Verificar con remito' }).click();
  const fila = (x) => t.locator('table tbody tr').filter({ hasText: x });
  await fila('Bondiola').locator('input').fill('42'); await fila('Bondiola').locator('input').press('Enter'); await fila('Bondiola').getByText(/−2/).waitFor();
  await fila('Matambre').locator('input').fill('10'); await fila('Matambre').locator('input').press('Enter'); await fila('Matambre').getByText('coincide').waitFor();
  await fila('Total').locator('input').fill('70'); await fila('Total').locator('input').press('Enter'); await fila('Total').getByText(/−1,75/).waitFor();
  await t.getByRole('button', { name: 'Cerrar pesada' }).click(); await t.getByText('Pesada cerrada').waitFor(); assert.equal(await t.locator('.pesada-col-carga input').count(), 0);
  await t.getByRole('button', { name: 'Reabrir para seguir pesando' }).click(); await t.locator('.pesada-col-carga input').first().waitFor();
});

await paso('4a. un ⚠ se resuelve en la tarjeta y la próxima entra solo', async () => {
  const t = await abrir('Frigo Sur'); await t.hover(); await t.getByTitle('Resolver este corte').nth(1).click();
  await t.getByText('«pechtio»').last().waitFor();
  const buscar = t.getByPlaceholder('Escribí para filtrar…'); if (await buscar.count()) { await buscar.fill('pech'); await buscar.press('Enter'); }
  await t.getByRole('button', { name: 'Aplicar' }).click();
  await hasta(async () => ((await db.doc('cortes/pechito').get()).data().alias || []).includes('pechtio'), 'alias');
  assert.equal((await pesada('Frigo Sur')).pesadas.filter((x) => x.corte === 'Pechito').length, 2);
  await cargarKg(t, 'pechtio', '5'); assert.equal((await pesada('Frigo Sur')).pesadas.at(-1).match, 'alias');
});

await paso('4b, 5 y 6. ingresa a Mercadería, resuelve ahí lo que falta y avisa lo que nunca entró', async () => {
  const t = await abrir('Frigo Sur'); await t.hover(); await t.getByRole('button', { name: 'Ingresar a Mercadería' }).click();
  await p.getByText('Revisar cortes', { exact: true }).waitFor(); await p.getByText(/Nunca entró Matambre de Frigo Sur/).waitFor(); await p.screenshot({ path: '/tmp/hoja-ingreso.png' });
  await p.getByRole('button', { name: 'Crear corte nuevo' }).click(); await p.getByRole('button', { name: 'Confirmar e ingresar' }).click();
  const g = await hasta(async () => { const x = await pesada('Frigo Sur'); return x.estado === 'ingresada' && x; }, 'ingresada');
  const e = (await db.doc('gestion_semanal/actual').get()).data().mercaderia.find((x) => x.id === g.mercaderiaId);
  const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']; console.log('    día', hoy, '→', e.dia, '(hoy es', `${dias[(corrido + 1) % 7]})`);
  if (corrido < 6) assert.equal(e.dia, dias[corrido + 1]);
  assert.deepEqual(Object.fromEntries(e.cortes.map((x) => [x.corte.toLowerCase(), x.kg])), { bondiola: 40, matambre: 10, pechito: 20, zarlanga: 3.25 });
  assert.ok((await leer('cortes')).some((x) => x.nombreNormalizado === 'zarlanga')); await t.getByText('Ingresada a Mercadería').waitFor();
});

await paso('6b. avisa la primera compra de un proveedor', async () => {
  const t = await abrir('Campo Nuevo'); await t.hover(); await cargarKg(t, 'Carré', '12'); await t.getByRole('button', { name: 'Ingresar a Mercadería' }).click();
  await p.getByText(/Es la primera vez que se ingresa mercadería de/).waitFor(); await p.getByRole('button', { name: 'Cancelar', exact: true }).last().click();
});

await paso('7. Mercadería, Gestión Semanal y Balance muestran la semana en curso', async () => {
  await p.goto(`${U}/gestion-semanal`); await p.getByText(/Frigo Sur/).first().waitFor(); await p.screenshot({ path: '/tmp/hoja-semana.png', fullPage: true });
  await p.goto(`${U}/balance`); await p.waitForTimeout(2500); const t = await p.locator('#root').innerText(); await p.screenshot({ path: '/tmp/hoja-balance.png', fullPage: true });
  assert.ok(/INVENTARIO\s+113 kg/.test(t), `el balance no muestra los 113 kg (73,25 que entraron y 40 de antes): ${t.slice(0, 500).replace(/\n+/g, ' / ')}`);
});

await paso('11. descartar y recuperar; borrar la entrada y volver a habilitar', async () => {
  await p.goto(`${U}/hoy`); let t = await abrir('Campo Nuevo'); await t.hover(); await t.getByRole('button', { name: 'Descartar' }).click();
  await p.getByText('Descartar pesada').waitFor(); await p.getByRole('button', { name: 'Descartar', exact: true }).last().click();
  await hasta(async () => (await pesada('Campo Nuevo')).estado === 'descartada'); await p.getByRole('button', { name: /Descartadas \(1\)/ }).click(); await p.getByRole('button', { name: 'Recuperar' }).click();
  await hasta(async () => (await pesada('Campo Nuevo')).estado === 'abierta'); assert.equal((await pesada('Campo Nuevo')).pesadas.length, 1);
  const id = (await pesada('Frigo Sur')).mercaderiaId; const ref = db.doc('gestion_semanal/actual'); const m = (await ref.get()).data().mercaderia; await ref.update({ mercaderia: m.filter((x) => x.id !== id) });
  t = await abrir('Frigo Sur'); await t.getByText('La entrada de Mercadería ya no existe').waitFor(); await t.getByRole('button', { name: 'Habilitar para ingresar de nuevo' }).click();
  await hasta(async () => (await pesada('Frigo Sur')).estado === 'cerrada'); await t.hover(); await t.getByRole('button', { name: 'Ingresar a Mercadería' }).click(); await p.getByRole('button', { name: 'Confirmar e ingresar' }).click();
  await hasta(async () => (await pesada('Frigo Sur')).estado === 'ingresada'); assert.equal((await ref.get()).data().mercaderia.length, 2);
});

const tarea = async (texto) => (await leer('agenda')).find((x) => x.texto === texto);
const anotar = async (x) => { const i = p.getByPlaceholder(/Anotá algo/); await i.fill(x); await i.press('Enter'); };
await paso('12. agenda: con hora y campana, sin hora, y pasar a hoy lo de ayer', async () => {
  await p.getByRole('button', { name: /▸ Agenda/ }).click(); await anotar('10 sacar vtv'); const a = await hasta(() => tarea('sacar vtv')); assert.equal(a.hora, '10:00'); assert.equal(!!a.alarma, true);
  await anotar('2 lomos para Juan'); const b = await hasta(() => tarea('2 lomos para Juan')); assert.ok(!b.hora); assert.ok(!b.alarma);
  await p.getByRole('button', { name: 'pasar a hoy' }).click(); await hasta(async () => (await tarea('llamar al contador')).fecha === hoy);
});

await paso('13. alarma: avisa, se pospone y no vuelve a sonar al recargar', async () => {
  const viejas = p.getByRole('alert').getByRole('button', { name: 'Cerrar' }); await p.waitForTimeout(16000); while (await viejas.count()) await viejas.first().click();
  const hora = new Intl.DateTimeFormat('es-AR', { timeZone: contexto.timezoneId, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(Date.now() + 60000);
  await anotar(`${hora} cobrar cheque`); await p.getByRole('alert').filter({ hasText: 'cobrar cheque' }).waitFor({ timeout: 90000 });
  await p.getByRole('button', { name: 'Posponer 10 min' }).click(); const t = await hasta(async () => { const x = await tarea('cobrar cheque'); return x.hora !== hora && x; }, 'pospuesta'); assert.ok(!t.avisadaAt); console.log('    de', hora, 'a', t.hora);
  await p.reload(); await p.getByText('HOJA DEL DÍA').first().waitFor(); await p.waitForTimeout(18000); assert.equal(await p.getByRole('alert').filter({ hasText: /cobrar cheque|sacar vtv/ }).count(), 0);
});

await paso('14. pedidos: cargar, tachar hasta armado, entregar y reabrir', async () => {
  await p.getByRole('button', { name: 'Nuevo pedido' }).click(); await p.getByPlaceholder(/Nombre \(cliente/).fill('Zona Oeste'); await p.getByPlaceholder(/Nombre \(cliente/).press('Enter');
  const b = p.locator('.hoy-cuadro').filter({ hasText: 'Zona Oeste' }); const suma = b.getByPlaceholder('Sumar corte y Enter'); const uno = async () => (await leer('pedidos')).find((x) => x.cliente === 'Zona Oeste');
  await suma.fill('2 bondiolas'); await suma.press('Enter'); await hasta(async () => (await uno()).renglones.length === 1); await suma.fill('12 b pata'); await suma.press('Enter'); await hasta(async () => (await uno()).renglones.length === 2);
  await b.getByRole('button', { name: '2 bondiolas' }).click(); await hasta(async () => (await uno()).renglones.some((r) => r.hecha)); assert.equal((await uno()).estado, 'pendiente');
  await b.getByRole('button', { name: '12 b pata' }).click(); await hasta(async () => (await uno()).estado === 'armado');
  await b.getByRole('button', { name: /ntregado/ }).click(); await hasta(async () => (await uno()).estado === 'entregado');
  await p.getByRole('button', { name: /▸ Entregados/ }).click(); await b.getByRole('button', { name: 'Reabrir' }).click(); await hasta(async () => (await uno()).estado !== 'entregado'); console.log('    reabierto queda', (await uno()).estado);
});

await paso('8. celular: se carga con el dedo y nada se sale de ancho', async () => {
  const q = await (await n.newContext({ ...contexto, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(); q.setDefaultTimeout(12000);
  await entrar(q, '/hoy'); await q.getByRole('button', { name: /▸ Pesadas/ }).tap(); await q.getByText('Campo Nuevo', { exact: true }).tap();
  const i = q.locator('.pesada-col-carga input'); await i.nth(0).fill('bondi'); await i.nth(1).tap(); await i.nth(1).fill('7,5'); await q.getByRole('button', { name: 'Agregar pesada' }).tap();
  await hasta(async () => (await pesada('Campo Nuevo')).pesadas.length === 2); assert.equal(await i.nth(1).getAttribute('inputmode'), 'decimal');
  await q.waitForTimeout(1200); assert.equal(await q.locator('.pesada-cuerpo').count(), 1, 'se cerró sola'); await q.screenshot({ path: '/tmp/hoja-celu.png', fullPage: true });
  const sobra = await q.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(sobra <= 0, `se sale ${sobra} px`);
});

console.log(errores.length ? `Errores de página: ${errores.join(' · ')}` : 'Sin errores de página');
console.log(mal || errores.length ? `${mal} con problemas` : 'Todo bien');
await n.close(); process.exit(mal || errores.length ? 1 : 0);
