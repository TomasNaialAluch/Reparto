// Aparatos nuevos, con navegadores de verdad y la base de prueba. Antes: lo mismo que prueba/cruce.mjs. Uso: npm run prueba:aparatos
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE } from './datos.mjs';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const REPARTO = process.env.REPARTO || 'http://localhost:5173';
const TRINIDAD = process.env.TRINIDAD || 'http://localhost:4321';
const CAPTURAS = process.env.CAPTURAS || '/tmp/aparatos';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const aparatos = async () => (await db.collection('equipo_aparatos').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const paso = async (n, fn) => { const t = Date.now(); await fn(); console.log(`✓ ${n} (${((Date.now() - t) / 1000).toFixed(1)} s)`); };

const navegador = await chromium.launch();
const compu = async (mas = {}) => {
  const p = await (await navegador.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 2, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', ...mas })).newPage();
  p.setDefaultTimeout(15000);
  return p;
};
const entrar = async (p, usuario) => {
  await p.goto(REPARTO);
  await p.getByPlaceholder('Usuario').fill(usuario);
  await p.getByPlaceholder('Clave').fill(CLAVE);
  await p.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await p.getByPlaceholder('Clave').waitFor({ state: 'detached' });
};
const adentro = (p) => p.locator('.cinta-prueba').waitFor();

try {
  await cargar();
  const jefe = await compu(); const factura = await compu();
  await paso('al entrar queda anotado, y al recargar no se repite', async () => {
    await entrar(jefe, 'gerente'); await adentro(jefe);
    await jefe.reload(); await adentro(jefe);
    const l = await aparatos();
    assert.equal(l.length, 1); assert.equal(l[0].avisoIntentos, 1); assert.equal(l[0].app, 'Mi Reparto');
  });
  await paso('sin anotarse no entra, aunque la página se saltee el paso', async () => {
    const p = await compu();
    await p.route('**/aparatoRegistrar', (r) => (r.request().method() === 'OPTIONS' ? r.continue() : r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"result":{"aparato":"x"}}' })));
    await entrar(p, 'reparto');
    await p.getByText('no tiene acceso').first().waitFor();
    assert.equal((await aparatos()).length, 1);
    await p.context().close();
  });
  await paso('el equipo por La Trinidad también queda anotado', async () => {
    const p = await compu({ ...devices['Pixel 7'] });
    await p.goto(`${TRINIDAD}/cuenta`);
    await p.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
    await p.locator('#form-entrar [name=mail]').fill('operario'); await p.locator('#form-entrar [name=clave]').fill(CLAVE); await p.locator('#form-entrar [type=submit]').click();
    await p.waitForURL('**/equipo**'); await p.getByText('Salir de mi cuenta').waitFor();
    const a = (await aparatos()).find((x) => x.mail.startsWith('operario'));
    assert.equal(a.app, 'La Trinidad, en el celular'); assert.equal(a.aparato, 'Chrome en celular Android');
    globalThis.celu = p;
  });
  await paso('el gerente ve la lista y cierra una sesión: se corta ahí en el momento', async () => {
    await entrar(factura, 'factura'); await adentro(factura);
    const a = (await aparatos()).find((x) => x.mail.startsWith('factura'));
    // El link del mail: abre ese aparato y no cierra nada.
    await jefe.goto(`${REPARTO}/equipo?aparato=${a.id}`);
    const caja = jefe.locator('#eq-aparatos');
    await caja.getByText('Facturación de prueba').waitFor();
    assert.equal(await caja.locator('.eq__fila').count(), 1);
    assert.equal((await aparatos()).find((x) => x.id === a.id).estado, 'abierto');
    await caja.getByRole('button', { name: 'Ver todos' }).click();
    await caja.getByText('Es este aparato').waitFor();
    assert.equal(await caja.locator('.eq__fila').count(), 3);
    const fila = caja.locator('.eq__fila', { hasText: 'Facturación' });
    await fila.getByRole('button', { name: 'Cerrar sesión' }).click();
    await fila.getByRole('button', { name: 'Sí, cerrar sesión' }).click();
    await factura.getByText('Un gerente cerró tu sesión').waitFor();
    await caja.getByText('Sesión cerrada', { exact: true }).waitFor();
  });
  await paso('en el celular también se corta', async () => {
    const caja = jefe.locator('#eq-aparatos');
    const fila = caja.locator('.eq__fila', { hasText: 'Operario' });
    await fila.getByRole('button', { name: 'Cerrar sesión' }).click();
    await fila.getByRole('button', { name: 'Sí, cerrar sesión' }).click();
    await globalThis.celu.getByText('Un gerente cerró tu sesión').waitFor();
  });
  await paso('si vuelve a entrar con la clave, es otro aviso', async () => {
    await factura.getByPlaceholder('Usuario').fill('factura'); await factura.getByPlaceholder('Clave').fill(CLAVE);
    await factura.getByRole('button', { name: 'Ingresar', exact: true }).click(); await adentro(factura);
    const a = (await aparatos()).find((x) => x.mail.startsWith('factura'));
    assert.equal(a.estado, 'abierto'); assert.ok(a.desde > a.cerradoEn);
  });
} catch (e) {
  console.log(`✗ ${String(e.message).slice(0, 900)}`); process.exitCode = 1;
  let i = 0; for (const c of navegador.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${CAPTURAS}/falla-${i++}.png` }).catch(() => {});
}
await navegador.close();
