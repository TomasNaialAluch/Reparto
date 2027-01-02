// Las apps instaladas de gerentes, operarios y clientes, con la base de prueba y un celular de mentira: se abren los mismos archivos
// que van adentro de cada .apk, con lo que pone Android (guardar, mandar, imprimir y el botón "atrás") simulado.
// Antes: npm run prueba:base y, en Latrinidadcortes/apps, `PUBLIC_PRUEBA=emulador npm run armar`. Necesita Playwright.
// APPS: la carpeta apps/www de Latrinidadcortes (por defecto, al lado de este repo).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import assert from 'node:assert/strict';
import { cargar, CLAVE, hoy } from './datos.mjs';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const APPS = process.env.APPS || join(import.meta.dirname, '../../Latrinidadcortes/apps/www');
const CAPTURAS = process.env.CAPTURAS || '/tmp/apps';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const leer = async (ruta) => (await db.doc(ruta).get()).data();
const hasta = async (fn, que) => { for (let i = 0; i < 60; i += 1) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 250); }); } assert.fail(que); };

/** Sirve los archivos de una app como Android: lo que no existe devuelve la pantalla. */
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const servir = (app, puerto) => new Promise((ok) => {
  const s = createServer((req, res) => {
    const ruta = normalize(new URL(req.url, 'http://x').pathname);
    let archivo = join(APPS, app, ruta === '/' ? 'index.html' : ruta);
    let cuerpo; try { cuerpo = readFileSync(archivo); } catch { archivo = join(APPS, app, 'index.html'); cuerpo = readFileSync(archivo); }
    res.writeHead(200, { 'content-type': TIPOS[extname(archivo)] || 'application/octet-stream' }).end(cuerpo);
  }).listen(puerto, () => ok(s));
});

const ANDROID = () => {
  window.__hecho = [];
  let atras;
  window.__atras = () => atras?.({ canGoBack: true });
  const anotar = (que) => async (o) => { window.__hecho.push({ que, ...o }); return {}; };
  const metodos = {
    Celular: { guardarImagen: anotar('foto'), compartir: anotar('compartir'), imprimir: anotar('imprimir'), avisar: anotar('avisar') },
    App: { addListener: (o, f) => { if (o.eventName === 'backButton') atras = f; return 'l'; }, removeListener: async () => {}, minimizeApp: anotar('minimizar') },
  };
  window.androidBridge = { postMessage: () => {} };
  window.Capacitor = {
    PluginHeaders: Object.entries(metodos).map(([name, m]) => ({ name, methods: Object.keys(m).map((k) => ({ name: k, rtype: k === 'addListener' ? 'callback' : 'promise' })) })),
    nativePromise: (p, m, o) => metodos[p][m](o), nativeCallback: (p, m, o, f) => metodos[p][m](o, f),
  };
};

let mal = 0;
const abiertas = {};
const errores = [];
const paso = async (nombre, fn) => {
  const t = Date.now();
  try { await fn(); console.log(`✓ ${nombre} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) {
    mal += 1; console.log(`✗ ${nombre}\n    ${String(e.message).split('\n').slice(0, 8).join('\n    ')}`);
    for (const [n, p] of Object.entries(abiertas)) await p.screenshot({ path: `${CAPTURAS}/falla-${mal}-${n}.png` }).catch(() => {});
  }
};
const navegador = await chromium.launch();
const abrir = async (nombre, puerto, opciones = {}) => {
  const ctx = await navegador.newContext({ ...devices['Pixel 7'], locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', ...opciones });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
  await p.addInitScript(ANDROID);
  await p.goto(`http://localhost:${puerto}/`);
  abiertas[nombre] = p;
  return p;
};
const foto = async (p, n) => {
  await p.waitForTimeout(350);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${n}: se sale de la pantalla`);
  await p.screenshot({ path: `${CAPTURAS}/${n}.png` });
};
const hecho = (p, que) => p.evaluate((q) => window.__hecho.filter((x) => x.que === q), que);
const entrarEquipo = async (p, usuario) => {
  await p.getByLabel('Tu usuario').fill(usuario); await p.getByLabel('Tu clave').fill(CLAVE);
  await p.getByRole('button', { name: 'Entrar', exact: true }).click();
};
const entrarCliente = async (p, mail) => {
  await p.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
  await p.locator('#form-entrar [name=mail]').fill(mail); await p.locator('#form-entrar [name=clave]').fill(CLAVE);
  await p.locator('#form-entrar [type=submit]').click();
};
const tocar = async (p, name) => { await p.waitForTimeout(650); await p.getByRole('button', { name }).filter({ visible: true }).first().click(); };

await cargar();
const servidores = await Promise.all([servir('gerentes', 4341), servir('operarios', 4342), servir('clientes', 4343)]);

await paso('cada app lleva solo lo suyo: la de clientes y la de operarios no tienen nada de los gerentes', async () => {
  const todo = (app) => readdirSync(join(APPS, app), { recursive: true }).filter((n) => /\.(js|html)$/.test(n)).map((n) => readFileSync(join(APPS, app, n), 'utf8')).join('\n');
  assert.match(todo('gerentes'), /chatAsistente/);
  assert.doesNotMatch(todo('operarios'), /chatAsistente/);
  assert.doesNotMatch(todo('clientes'), /chatAsistente|Cargar los kilos|boletas_venta/);
  ['gerentes', 'operarios', 'clientes'].forEach((a) => assert.doesNotMatch(readFileSync(join(APPS, a, 'index.html'), 'utf8'), /fonts\.googleapis/, `${a}: las letras tienen que ir adentro`));
});

const op = await abrir('operario', 4342);
await paso('operario: entra, carga kilos y con "atrás" vuelve de a un paso sin cerrar la app', async () => {
  await foto(op, 'operario-1-entrar');
  await entrarEquipo(op, 'operario');
  await op.getByText('¿Qué vas a hacer?').waitFor();
  await foto(op, 'operario-2-inicio');
  await op.getByRole('button', { name: 'Cargar los kilos de los pedidos' }).click();
  await op.getByRole('button', { name: /Carnicería Ana/ }).click();
  await foto(op, 'operario-3-pedido');
  await op.evaluate(() => window.__atras()); await op.getByRole('button', { name: /^Faltan/ }).waitFor();
  await op.evaluate(() => window.__atras()); await op.getByText('¿Qué vas a hacer?').waitFor();
  assert.equal((await hecho(op, 'minimizar')).length, 0);
  await op.evaluate(() => window.__atras());
  await hasta(async () => (await hecho(op, 'minimizar')).length === 1, 'en la primera pantalla tiene que quedar atrás');
  await op.getByRole('button', { name: 'Cargar los kilos de los pedidos' }).click();
  await op.getByRole('button', { name: /Carnicería Ana/ }).click();
  await op.locator('.ce-fila').first().click();
  await op.getByRole('textbox').fill('19,5'); await foto(op, 'operario-4-kilos');
  await op.getByRole('button', { name: 'Guardar' }).click();
  await hasta(async () => (await leer('pedidos/p-ana')).renglones.some((r) => String(r.kg) === '19,5'), 'no se guardaron los kilos');
});
await paso('operario: sin señal al abrir lo dice, y al volver sigue adentro', async () => {
  await op.route(/:(8080|9099|5001)\//, (r) => r.abort('internetdisconnected'));
  await op.goto('http://localhost:4342/');
  await op.getByText('No hay señal.').waitFor({ timeout: 30000 });
  await foto(op, 'operario-5-sin-senal');
  await op.unroute(/:(8080|9099|5001)\//);
  await op.getByRole('button', { name: 'Probar de nuevo' }).click();
  await op.getByText('¿Qué vas a hacer?').waitFor();
});

await paso('cada uno en su app: el chofer no entra en la de operarios, ni el operario en la de gerentes', async () => {
  const a = await abrir('ajeno-1', 4342); await entrarEquipo(a, 'chofer'); await a.getByText('Esta app es para los operarios.').waitFor();
  const b = await abrir('ajeno-2', 4341); await entrarEquipo(b, 'operario'); await b.getByText('Esta app es para los gerentes.').waitFor();
  await foto(b, 'gerente-x-ajena');
  await b.getByRole('button', { name: 'Salir de mi cuenta' }).click(); await b.getByLabel('Tu usuario').waitFor();
  const c = await abrir('ajeno-3', 4343); await entrarCliente(c, 'operario'); await c.getByText('Esta app es para los clientes.').waitFor();
});

await paso('gerente: entra al asistente y ve lo que cargó el operario', async () => {
  const ge = await abrir('gerente', 4341);
  await foto(ge, 'gerente-1-entrar');
  await entrarEquipo(ge, 'gerente');
  await ge.getByText('¿Qué querés hacer?').waitFor();
  await foto(ge, 'gerente-2-inicio');
  await tocar(ge, 'Pedidos y kilos de hoy'); await ge.getByText('Carnicería Ana').filter({ visible: true }).first().waitFor();
  await foto(ge, 'gerente-3-pedidos');
  await ge.evaluate(() => window.__atras()); await ge.getByText('¿Qué querés hacer?').waitFor();
});
await paso('gerente: el comprobante se imprime y se manda por Android, con todo adentro', async () => {
  const ge = abiertas.gerente;
  await db.doc('contactos/c-ana').update({ 'contacto.email': 'ana@ejemplo.com' });
  // Lo que contestaría la IA. La boleta la crea de verdad el código de la app, al confirmar la tarjeta.
  const accion = { id: 'x1', tipo: 'app', kind: 'boleta_nueva', resumen: 'Boleta nueva para Carnicería Ana',
    datos: { clienteId: 'c-ana', cliente: 'Carnicería Ana', fecha: hoy, facturar: false, ivaPct: 0, renglones: [{ productoId: 'bondiola', producto: 'Bondiola', kg: 10, precioKg: 9000, subtotal: 90000, fuente: 'ficha' }] } };
  await ge.route('**/chatAsistente', (r) => r.fulfill({ contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: `data: ${JSON.stringify({ result: { texto: 'Listo.', acciones: [accion] } })}\n\n` }));
  await tocar(ge, 'Hacer una boleta'); await tocar(ge, 'Escribir'); await ge.locator('textarea:visible').fill('Ana 10 de bondiola'); await tocar(ge, 'Mandar');
  await tocar(ge, 'Crear boleta');
  await ge.getByText('¿Qué hacemos con el comprobante?').waitFor();
  await foto(ge, 'gerente-4-comprobante');
  await tocar(ge, 'Imprimirlo');
  await hasta(async () => (await hecho(ge, 'imprimir')).length === 1, 'no llegó a la impresión');
  const [{ html }] = await hecho(ge, 'imprimir');
  assert.match(html, /Carnicería Ana/); assert.match(html, /data:image\/png/); assert.match(html, /data:font\/woff2/);
  assert.ok(!html.includes('http://localhost'), 'la hoja no puede depender de los archivos de la app');
  await tocar(ge, /Mandarlo por mail/);
  await hasta(async () => (await hecho(ge, 'compartir')).length === 1, 'no llegó a compartir');
  const [pdf] = await hecho(ge, 'compartir');
  assert.equal(pdf.mail, 'ana@ejemplo.com'); assert.match(pdf.asunto, /Comprobante de venta/); assert.match(pdf.nombre, /\.pdf$/);
  assert.equal(Buffer.from(pdf.datos, 'base64').subarray(0, 4).toString(), '%PDF');
  await ge.getByText('Elegí tu correo y mandalo').waitFor();
});

await paso('cliente: entra, ve lo suyo, abre un comprobante y lo guarda en las fotos', async () => {
  const cl = await abrir('cliente', 4343);
  await cl.getByRole('heading', { name: 'Entrá a tu cuenta' }).waitFor();
  assert.equal(await cl.getByText('Google').filter({ visible: true }).count(), 0);
  await foto(cl, 'cliente-1-entrar');
  await entrarCliente(cl, 'ana@ejemplo.com');
  await cl.getByRole('button', { name: 'Hacer un pedido' }).filter({ visible: true }).waitFor();
  await foto(cl, 'cliente-2-inicio');
  await cl.getByRole('button', { name: /Mis comprobantes/ }).click();
  await cl.getByRole('button', { name: 'Ver comprobante' }).first().click();
  await cl.locator('#comp-dialogo[open]').waitFor(); await cl.waitForTimeout(3500);
  await foto(cl, 'cliente-3-comprobante');
  await cl.getByRole('button', { name: 'Guardar', exact: true }).click();
  await hasta(async () => (await hecho(cl, 'foto')).length >= 1, 'no llegó a las fotos');
  const [f] = await hecho(cl, 'foto');
  assert.equal(f.mime, 'image/png'); assert.match(f.nombre, /^Comprobante La Trinidad .*\.png$/);
  await cl.evaluate(() => window.__atras()); await cl.locator('#comp-dialogo[open]').waitFor({ state: 'detached' });
  await cl.getByRole('heading', { name: 'Mis comprobantes' }).waitFor();
  await cl.evaluate(() => window.__atras()); await cl.getByRole('button', { name: 'Hacer un pedido' }).filter({ visible: true }).waitFor();
  await cl.evaluate(() => window.__atras());
  await hasta(async () => (await hecho(cl, 'minimizar')).length === 1, 'en el inicio tiene que quedar atrás');
});
await paso('cliente: pide por el chat', async () => {
  const cl = abiertas.cliente;
  await cl.getByRole('button', { name: 'Hacer un pedido' }).filter({ visible: true }).first().click();
  await hasta(async () => (await cl.locator('.chat__m:not(.chat__m--yo):not(.chat__m--espera)').count()) >= 2, 'el bot no contestó');
  await foto(cl, 'cliente-4-chat');
});
await paso('en un celular chico (320) no se sale nada', async () => {
  for (const [n, puerto] of [['gerentes', 4341], ['operarios', 4342], ['clientes', 4343]]) {
    const p = await abrir(`chico-${n}`, puerto, { viewport: { width: 320, height: 600 } });
    await p.getByRole('button').first().waitFor();
    await foto(p, `chico-${n}`);
  }
});

if (errores.length) console.log(`Errores de página:\n  ${[...new Set(errores)].join('\n  ')}`);
console.log(mal ? `\n${mal} paso(s) fallaron. Capturas en ${CAPTURAS}` : `\nTodo bien. Capturas en ${CAPTURAS}`);
await navegador.close();
servidores.forEach((s) => s.close());
process.exit(mal ? 1 : 0);
