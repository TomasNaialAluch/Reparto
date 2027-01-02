// Prueba de punta a punta de la app instalada del chofer, con la base de prueba de esta compu y un celular de mentira (un
// navegador al que se le simulan la ubicación, los avisos y el corte de señal): facturar el reparto arma el recorrido → el
// chofer sale, llega, entrega y cobra → sin señal, cierra la app y no se pierde nada → todo llega a la lista y al gerente.
// Antes: npm run prueba:base, Mi Reparto (5173) y La Trinidad (4321) andando, y en Latrinidadcortes/app-chofer
// `PUBLIC_PRUEBA=emulador npm run dev`. Ver app-chofer/README.md en Latrinidadcortes. Necesita Playwright.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE } from './datos.mjs';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const REPARTO = process.env.REPARTO || 'http://localhost:5173';
const TRINIDAD = process.env.TRINIDAD || 'http://localhost:4321';
const APP = process.env.APP || 'http://localhost:4330';
const CAPTURAS = process.env.CAPTURAS || '/tmp/chofer-app';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const leer = async (ruta) => (await db.doc(ruta).get()).data();
const hasta = async (fn, que) => { for (let i = 0; i < 60; i += 1) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 250); }); } assert.fail(que); };

/** Lo que pone Android: la ubicación en segundo plano, los avisos y el botón atrás. */
const ANDROID = () => {
  const cb = {};
  window.__avisos = []; window.__vigilantes = 0;
  window.__mover = (lat, lng) => Object.values(cb).forEach((f) => f({ latitude: lat, longitude: lng, accuracy: 8, speed: 5, bearing: 90, time: Date.now() }));
  window.__negar = false;
  let n = 0;
  // El mismo puente que usa Capacitor en Android: cada pedido llega con el nombre del complemento, el método y los datos.
  const metodos = {
    BackgroundGeolocation: {
      addWatcher: (o, f) => { if (window.__negar) { f(undefined, { code: 'NOT_AUTHORIZED' }); return 'x'; } n += 1; cb[n] = f; window.__vigilantes += 1; return String(n); },
      removeWatcher: async ({ id }) => { if (cb[id]) { delete cb[id]; window.__vigilantes -= 1; } },
      openSettings: async () => { window.__ajustes = true; },
    },
    LocalNotifications: {
      requestPermissions: async () => ({ display: 'granted' }), createChannel: async () => {},
      schedule: async ({ notifications }) => { window.__avisos.push(...notifications); return { notifications }; },
      addListener: (o, f) => { window.__tocarAviso = (x) => f({ notification: x }); return 'l1'; }, removeListener: async () => {},
    },
    App: { addListener: () => 'l2', removeListener: async () => {}, minimizeApp: async () => {} },
    CapacitorHttp: { post: async ({ url, headers, data }) => { const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(data) }); return { status: r.status, data: await r.json() }; } },
  };
  const DEVOLUCION = ['addWatcher', 'addListener'];
  window.androidBridge = { postMessage: () => {} };
  window.Capacitor = {
    PluginHeaders: Object.entries(metodos).map(([name, m]) => ({ name, methods: Object.keys(m).map((k) => ({ name: k, rtype: DEVOLUCION.includes(k) ? 'callback' : 'promise' })) })),
    nativePromise: (p, m, o) => metodos[p][m](o), nativeCallback: (p, m, o, f) => metodos[p][m](o, f),
  };
};

/** El celular se entera de que se fue o volvió la señal. */
const SENAL = (hay) => { Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => hay }); window.dispatchEvent(new Event(hay ? 'online' : 'offline')); };

let mal = 0;
const abiertas = {};
const errores = [];
const paso = async (nombre, fn) => {
  const t = Date.now();
  try { await fn(); console.log(`✓ ${nombre} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) {
    mal += 1; console.log(`✗ ${nombre}\n    ${String(e.message).split('\n').slice(0, 8).join('\n    ')}`);
    for (const [n, p] of Object.entries(abiertas)) await p.screenshot({ path: `${CAPTURAS}/falla-${mal}-${n}.png` }).catch(() => {});
    if (process.env.PARAR) { console.log([...new Set(errores)].join('\n')); process.exit(1); }
  }
};
const navegador = await chromium.launch();
const abrir = async (nombre, opciones) => {
  const ctx = await navegador.newContext({ ...devices['Pixel 7'], locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', ...opciones });
  const p = await ctx.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
  abiertas[nombre] = p;
  return p;
};
const foto = (p, n) => p.screenshot({ path: `${CAPTURAS}/${n}.png` });

await cargar();
await Promise.all([
  db.doc('pedidos/p-ana').update({ 'renglones': [{ id: 'a1', texto: '20 kg Bondiola', kg: '20', hecha: true }] }),
  db.doc('contactos/c-ana').update({ fiscal: { domicilioFiscal: 'Domicilio fiscal 999' } }),
  db.doc('contactos/c-sin').update({ 'contacto.ubicacion': null }),
  db.doc('pedidos_config/mapa_reparto').set({ depositos: [{ id: 'negocio', nombre: 'El negocio', lat: -34.665, lng: -58.515 }], depositoActivo: 'negocio' }),
]);
const compu = await abrir('gerente-compu', { viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined });
const app = await abrir('app');
const celu = await abrir('gerente-celu');
await app.addInitScript(ANDROID);

await paso('al facturar el reparto se arma el recorrido solo, con la dirección de entrega, y la lista sale en ese orden', async () => {
  await compu.goto(`${REPARTO}/pedidos`);
  await compu.getByPlaceholder('Usuario').fill('gerente'); await compu.getByPlaceholder('Clave').fill(CLAVE);
  await compu.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await compu.getByRole('button', { name: /Reparto 1/ }).first().click();
  await compu.getByRole('button', { name: /Validar y facturar reparto 1/ }).click();
  await compu.getByRole('button', { name: 'Facturar, armar lista e imprimir' }).click();
  await hasta(async () => (await leer('pedidos_repartos/reparto-hoy')).listaMiRepartoId, 'no se armó la lista');
  const { recorrido, listaMiRepartoId } = await leer('pedidos_repartos/reparto-hoy');
  assert.deepEqual(recorrido.paradas.map((x) => x.id), ['p-beto', 'p-ana', 'p-sin']);
  assert.equal(recorrido.sinUbicar, 1);
  assert.deepEqual((await leer(`repartos/${listaMiRepartoId}`)).clientes.map((c) => c.address), ['Avenida Inventada 456', 'Calle Falsa 123', 'Pasaje Prueba 7']);
});

await paso('el chofer entra con su usuario, ve la lista en orden y empieza; sin permiso le dice qué hacer', async () => {
  await app.goto(APP);
  await foto(app, '1-entrar');
  await app.getByLabel('Tu usuario').fill('chofer'); await app.getByLabel('Tu clave').fill(CLAVE);
  await app.getByRole('button', { name: 'Entrar', exact: true }).click();
  await app.getByText('Faltan 3').waitFor();
  assert.deepEqual((await app.locator('.ce-fila b').allInnerTexts()), ['Parrilla Beto', 'Carnicería Ana', 'Almacén Sin Cuenta']);
  await app.evaluate(() => { window.__negar = true; });
  await app.getByRole('button', { name: 'Empezar el reparto' }).click();
  await app.getByRole('button', { name: 'Abrir los permisos' }).waitFor();
  await app.evaluate(() => { window.__negar = false; });
  await app.getByRole('button', { name: 'Empezar el reparto' }).click();
  await app.getByRole('button', { name: 'Próximo: Parrilla Beto' }).waitFor();
  await foto(app, '2-en-camino');
});

await paso('la ubicación llega a la base y cerca del cliente avisa "Estás llegando"', async () => {
  await app.evaluate(() => window.__mover(-34.69, -58.55));
  await hasta(async () => (await leer('chofer_ubicaciones/reparto-hoy'))?.activo, 'no llegó la posición');
  const u = await leer('chofer_ubicaciones/reparto-hoy');
  assert.equal(u.lat, -34.69); assert.ok(Date.now() - u.ts.toMillis() < 60000); assert.equal(u.nombre, 'Chofer de prueba');
  assert.equal(await app.evaluate(() => window.__avisos.length), 0);
  await app.evaluate(() => window.__mover(-34.6621, -58.5121));
  await app.getByText('Estás llegando a').waitFor();
  await foto(app, '3-llegando');
  const aviso = await app.evaluate(() => window.__avisos[0]);
  assert.match(aviso.title, /Estás llegando a Parrilla Beto/);
  await hasta(async () => (await leer('pedidos/p-beto')).visita?.cerca, 'no se anotó que está cerca');
  await app.evaluate(() => window.__tocarAviso(window.__avisos[0]));
  await app.getByRole('button', { name: 'Llegué' }).waitFor();
  await foto(app, '4-cliente');
});

await paso('Llegué, Ya descargué, entregué y pagó una parte: pasa solo a la lista de Mi Reparto', async () => {
  await app.getByRole('button', { name: 'Llegué' }).click();
  await app.getByRole('button', { name: 'Ya descargué' }).click();
  await foto(app, '5-descargado');
  await app.getByRole('button', { name: 'Ya lo entregué' }).click();
  await app.getByRole('button', { name: 'Pagó una parte' }).click();
  await app.getByRole('textbox').fill('50000'); await app.getByRole('button', { name: 'Seguir' }).click();
  await app.getByRole('button', { name: 'En efectivo' }).click();
  await app.getByText('Hechas 1').waitFor();
  const { listaMiRepartoId } = await leer('pedidos_repartos/reparto-hoy');
  await hasta(async () => (await leer(`repartos/${listaMiRepartoId}`)).clientes.find((c) => c.pedidoId === 'p-beto').paymentStatus === 'partial', 'no pasó a la lista');
});

await paso('el gerente lo ve en su app, en el momento', async () => {
  await celu.goto(`${TRINIDAD}/cuenta`);
  await celu.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
  await celu.locator('#form-entrar [name=mail]').fill('gerente'); await celu.locator('#form-entrar [name=clave]').fill(CLAVE);
  await celu.locator('#form-entrar [type=submit]').click();
  await celu.getByText(/Parrilla Beto: entregado/).waitFor({ timeout: 30000 });
  await foto(celu, '6-gerente-aviso');
  await celu.getByText(/Parrilla Beto: entregado/).click();
  await celu.getByText('1 de 3 entregados').waitFor();
  await foto(celu, '7-gerente-reparto');
});

await paso('sin señal: entrega y cobra, se cierra la app, la abre de nuevo y no se perdió nada', async () => {
  const corte = (r) => r.abort('internetdisconnected');
  const BASE = /:(8080|9099|5001)\//;
  await app.route(BASE, corte);
  await app.evaluate(SENAL, false);
  await app.getByText(/No hay señal\. Seguí anotando: queda guardado/).waitFor();
  await foto(app, '8-sin-senal');
  await app.getByRole('button', { name: 'Próximo: Carnicería Ana' }).click();
  await app.getByRole('button', { name: 'Ya lo entregué' }).click();
  await app.getByRole('button', { name: 'Sí, pagó todo' }).click();
  await app.getByRole('button', { name: 'Por transferencia' }).click();
  await app.getByText('Hechas 2').waitFor();
  // Android mata la app: se cierra y se abre otra vez, todavía sin señal.
  await app.waitForTimeout(500); // guardar en el celular tarda unos milisegundos: nadie la cierra en el mismo instante en que toca
  const ctx = app.context(); await app.close();
  const otra = await ctx.newPage(); otra.setDefaultTimeout(20000); abiertas.app = otra;
  otra.on('pageerror', (e) => errores.push(`app: ${e.message}`));
  await otra.addInitScript(ANDROID); await otra.addInitScript(SENAL, false); await otra.route(BASE, corte);
  await otra.goto(APP);
  await otra.getByText('Hechas 2').waitFor();
  assert.equal((await leer('pedidos/p-ana')).entrega, undefined, 'no tendría que haber salido todavía');
  await hasta(async () => otra.evaluate(() => window.__vigilantes === 1), 'no retomó la ubicación sola');
  await foto(otra, '9-abierta-sin-senal');
  await otra.getByRole('button', { name: 'Salir de mi cuenta' }).click();
  await otra.getByText(/Todavía hay cosas sin mandar/).waitFor();
  await otra.unroute(BASE, corte);
  await otra.evaluate(SENAL, true);
  await hasta(async () => (await leer('pedidos/p-ana')).cobros?.length === 1, 'no salió lo anotado sin señal');
  const p = await leer('pedidos/p-ana');
  assert.equal(p.entrega.estado, 'entregado'); assert.equal(p.cobros[0].medio, 'transferencia');
  const { listaMiRepartoId } = await leer('pedidos_repartos/reparto-hoy');
  await hasta(async () => (await leer(`repartos/${listaMiRepartoId}`)).clientes.find((c) => c.pedidoId === 'p-ana').paymentStatus === 'paid', 'no pasó a la lista');
});

await paso('termina: se corta la ubicación y puede salir de su cuenta', async () => {
  const p = abiertas.app;
  await p.getByRole('button', { name: 'Próximo: Almacén Sin Cuenta' }).click();
  assert.match(await p.getByRole('link', { name: 'Cómo llegar' }).getAttribute('href'), /destination=Pasaje%20Prueba%207/);
  await p.getByRole('button', { name: 'No pude entregar' }).click();
  await p.getByText('Terminaste.').waitFor();
  await foto(p, '10-termino');
  await p.getByRole('button', { name: 'Terminar el reparto' }).click();
  await hasta(async () => (await leer('chofer_ubicaciones/reparto-hoy')).activo === false, 'la ubicación sigue activa');
  assert.equal(await p.evaluate(() => window.__vigilantes), 0);
  await p.getByRole('button', { name: 'Salir de mi cuenta' }).click();
  await p.getByLabel('Tu usuario').waitFor();
});

await paso('en la compu, Entregas muestra el recorrido y lo que quedó debiendo', async () => {
  await compu.goto(`${REPARTO}/entregas`);
  await compu.getByText('2 de 3').waitFor();
  await compu.getByText('3 paradas en orden.').waitFor();
  await foto(compu, '11-entregas');
});

if (errores.length) console.log(`Errores de página:\n  ${[...new Set(errores)].join('\n  ')}`);
console.log(mal ? `\n${mal} paso(s) fallaron. Capturas en ${CAPTURAS}` : `\nTodo bien. Capturas en ${CAPTURAS}`);
await navegador.close();
process.exit(mal ? 1 : 0);
