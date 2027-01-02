// Lo que antes se hacía solo a mano, pedido al asistente desde el celular: imprimir, la foto de un pago, la pantalla del local,
// zonas, direcciones, orden de recorridos y tablas; y el botón para lo que necesita la pantalla grande. También en la compu.
// Antes: lo mismo que prueba/cruce.mjs. Uso: npm run prueba:todo. La IA es un guion y Google Maps es de mentira.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE, hoy } from './datos.mjs';
import { getFirestore, FieldValue } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { ejecutarAgente } from '../functions/agente.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const REPARTO = process.env.REPARTO || 'http://localhost:5173';
const TRINIDAD = process.env.TRINIDAD || 'http://localhost:4321';
const CAPTURAS = process.env.CAPTURAS || '/tmp/todo';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const espera = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const leer = async (ruta) => (await db.doc(ruta).get()).data();
const DIA = 'Lunes';

const GUION = [
  [/papeles de los pedidos/, { name: 'pedidos_imprimir', datos: {} }],
  [/imprimí la boleta/, { name: 'boleta_ver', datos: { boleta: 'b-ana' } }],
  [/foto del pago/, { name: 'pago_foto', datos: { pago: 'pago-ana' } }],
  [/volumen/, { name: 'pantalla_voz', datos: { volumen: 20 } }],
  [/precios del día/, { name: 'pantalla_precios', datos: { precios: [{ nombre: 'Bondiola', precio: 9000 }, { nombre: 'Carré', precio: 7500 }] } }],
  [/no muestres la noticia/, { name: 'pantalla_noticia', datos: { noticia: 'exportación', mostrar: false } }],
  [/zona nueva/, { name: 'zona_crear', datos: { nombre: 'Centro', barrios: ['Almagro', 'Balvanera'], dias: [DIA] } }],
  [/mejor orden/, { name: 'recorrido_mejor_orden', datos: { dia: DIA } }],
  [/primera fila/, { name: 'tabla_mover_fila', datos: { tabla: 'Lista chica', fila: 'Carré', posicion: 1 } }],
  [/cheques del excel/, { usa: 'abrir_pantalla', datos: { ruta: '/libro-cheques' } }],
];
const contestar = async (r) => {
  if (r.request().method() === 'OPTIONS') { await r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); return; }
  const { mensajes, pantalla, vistas } = JSON.parse(r.request().postData()).data;
  const caso = GUION.find(([x]) => x.test(mensajes?.at(-1)?.texto))?.[1];
  let turno = 0;
  const crearModelo = () => ({ startChat: () => ({ sendMessage: async () => { turno += 1; const t = turno; return { response: { functionCalls: () => (t === 1 && caso ? [{ name: caso.usa || 'preparar_accion', args: caso.usa ? caso.datos : { accion: caso.name, datos_json: JSON.stringify(caso.datos) } }] : []), text: () => 'Acá está.' } }; } }) });
  const result = mensajes ? await ejecutarAgente({ db, FieldValue, uid: 'u', mensajes, pantalla, vistas, permisos: ['gerente'], crearModelo, soloLectura: true }) : { ok: true };
  const deAPartes = /event-stream/.test(r.request().headers().accept || '');
  await r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: deAPartes ? 'text/event-stream' : 'application/json', body: deAPartes ? `data: ${JSON.stringify({ result })}\n\n` : JSON.stringify({ result }) });
};

const navegador = await chromium.launch();
let p; let mal = 0; const errores = [];
const paso = async (nombre, fn) => {
  const t = Date.now();
  try { await fn(); console.log(`✓ ${nombre} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) {
    mal += 1; console.log(`✗ ${nombre}\n    ${String(e.message).split('\n').slice(0, 9).join('\n    ')}`);
    await p.screenshot({ path: `${CAPTURAS}/falla-${mal}.png` }).catch(() => {});
  }
};
const pagina = async (mas) => {
  p = await (await navegador.newContext({ deviceScaleFactor: 2, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', ...mas })).newPage();
  p.setDefaultTimeout(12000); p.on('pageerror', (e) => errores.push(e.message));
  await p.route('**/chatAsistente', contestar);
  return p;
};
const celular = async (usuario, clave, [width, height] = [390, 780]) => {
  await pagina({ viewport: { width, height }, isMobile: true, hasTouch: true });
  await p.goto(`${TRINIDAD}/cuenta`);
  await p.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
  await p.locator('#form-entrar [name=mail]').fill(usuario); await p.locator('#form-entrar [name=clave]').fill(clave);
  await p.locator('#form-entrar [type=submit]').click();
};
const tocar = async (nombre, exact = false) => { const b = p.getByRole('button', { name: nombre, exact }).filter({ visible: true }).first(); await b.waitFor(); await espera(650); await b.click(); };
/** Foto, y que se lea y se pueda tocar: letra de 17 px o más, botones de 48 px o más, nada que se salga del costado. */
const mirar = async (nombre) => {
  await espera(400);
  await p.screenshot({ path: `${CAPTURAS}/${p.viewportSize().width}-${nombre}.png`, fullPage: true });
  const fallas = await p.evaluate(() => [...document.querySelectorAll('.ce *, .celu *')].flatMap((e) => {
    const r = e.getBoundingClientRect(); const que = `${e.tagName}.${e.className} "${(e.textContent || '').slice(0, 30)}"`; const f = [];
    if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return f;
    const px = parseFloat(getComputedStyle(e).fontSize);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && px < 17) f.push(`letra ${px}: ${que}`);
    if ((e.tagName === 'BUTTON' || (e.tagName === 'INPUT' && e.type !== 'checkbox')) && r.height < 47.5) f.push(`alto ${Math.round(r.height)}: ${que}`);
    if (r.right > document.documentElement.clientWidth + 1 || r.left < -1) f.push(`se sale ${Math.round(r.right)}: ${que}`);
    return f;
  }));
  assert.deepEqual([...new Set(fallas)].slice(0, 6), [], nombre);
};
const pedir = async (texto) => {
  if (await p.getByRole('button', { name: 'Escribir', exact: true }).filter({ visible: true }).count()) await tocar('Escribir', true);
  await p.locator('textarea:visible').fill(texto); await tocar('Mandar', true);
};
const nueva = async (texto) => { await p.goto(`${TRINIDAD}/equipo`); await p.getByText('¿Qué querés hacer?').waitFor(); await pedir(texto); };
const boton = () => p.locator('.as-tarjeta .as-btn--ok').filter({ visible: true }).last();
const confirmar = async () => { await espera(700); await boton().click(); await p.locator('.as-tarjeta').filter({ visible: true }).getByText('✔ Listo').waitFor(); };
/** Lo que se mandó a imprimir: queda en el marco invisible. */
const impreso = async () => { await p.waitForFunction(() => window.__impreso); const t = await p.evaluate(() => window.__impreso); await p.evaluate(() => { window.__impreso = null; }); return t; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

await cargar();
await db.doc('boletas_venta/b-ana').set({ origen: 'facturacion', clienteNombre: 'Carnicería Ana', clienteId: 'c-ana', fecha: hoy, renglones: [{ producto: 'Bondiola', productoId: 'bondiola', kg: 20, precioKg: 9000, total: 180000, subtotal: 180000 }], ajustes: [], subtotal: 180000, total: 180000, factura: null, createdAt: new Date().toISOString() });
await db.doc('pagos_recibidos/pago-ana').set({ cliente: 'Carnicería Ana', monto: 180000, estado: 'por_confirmar', comprobante: { ruta: 'comprobantes/c-ana/foto.png', tipo: 'image/png' } });
await db.doc('tablas_precios/chica').set({ nombre: 'Lista chica', columnas: ['Corte', 'Precio'], filas: [{ valores: ['Bondiola', '9000'] }, { valores: ['Carré', '7500'] }] });
await db.doc('pantalla_publicidad/hoy').set({ noticias: { items: [{ id: 'n1', titulo: 'Sube el novillo', fuente: 'Infocampo' }, { id: 'n2', titulo: 'Récord de exportación', fuente: 'Ámbito' }] } });
await db.doc('pedidos_config/mapa_reparto').set({ deposito: { lat: -34.60, lng: -58.5 } });
await db.doc('pedidos_recorridos/semana-1').set({ dia: 1, paradas: [{ id: 'lejos', tipo: 'cliente', nombre: 'Lejos', detalle: '', lat: -34.7, lng: -58.5 }, { id: 'cerca', tipo: 'cliente', nombre: 'Cerca', detalle: '', lat: -34.61, lng: -58.5 }] });

for (const ancho of [[390, 780], [320, 640]]) {
  await celular('gerente', CLAVE, ancho); await p.waitForURL('**/equipo**');
  const w = ancho[0];
  await p.addInitScript(() => { const f = HTMLIFrameElement.prototype; const d = Object.getOwnPropertyDescriptor(f, 'contentWindow'); Object.defineProperty(f, 'contentWindow', { get() { const v = d.get.call(this); if (v && !v.__s) { v.__s = 1; v.print = () => { window.__impreso = v.document.body.innerText; }; } return v; } }); });
  await p.route('**/v0/b/**', (r) => (r.request().url().includes('alt=media') ? r.fulfill({ contentType: 'image/png', body: PNG }) : r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ name: 'comprobantes/c-ana/foto.png', bucket: 'x', downloadTokens: 't' }) })));
  await paso(`${w} px: imprime los pedidos de hoy`, async () => {
    await nueva('dame los papeles de los pedidos'); await p.getByRole('button', { name: 'Imprimir', exact: true }).waitFor(); await mirar('01-imprimir');
    await tocar('Imprimir', true); assert.match(await impreso(), /Ana[^]*Bondiola/i);
  });
  await paso(`${w} px: la boleta, con todo lo que se puede hacer`, async () => { await nueva('imprimí la boleta de Ana'); await p.getByRole('button', { name: /Imprimir/ }).waitFor(); await mirar('02-boleta'); await tocar(/Imprimir/); assert.match(await impreso(), /Bondiola/i); });
  await paso(`${w} px: la foto de un pago`, async () => { await nueva('mostrame la foto del pago de Ana'); await p.locator('.as-foto').waitFor(); await mirar('03-foto'); });
  await paso(`${w} px: lo que necesita la pantalla grande tiene su botón`, async () => {
    await nueva('quiero traer los cheques del excel'); const l = p.getByRole('link', { name: 'Abrir Libro de cheques en Mi Reparto' }); await l.waitFor(); assert.equal(await l.getAttribute('href'), `${REPARTO}/libro-cheques`); await mirar('04-abrir');
    await p.goto(`${TRINIDAD}/equipo`); await tocar('Más cosas'); await p.getByRole('link', { name: 'Abrir Mi Reparto completo' }).waitFor(); await mirar('05-mas');
  });
  if (w === 390) {
    const celu = p;
    await pagina({ viewport: { width: 1280, height: 720 } }); const tele = p;
    await tele.goto(`${REPARTO}/pantalla`); await tele.getByPlaceholder('Usuario').fill('operario'); await tele.getByPlaceholder('Clave').fill(CLAVE); await tele.getByRole('button', { name: 'Ingresar', exact: true }).click(); await tele.getByPlaceholder('Clave').waitFor({ state: 'detached' });
    p = celu;
    const ajustes = () => tele.evaluate(() => JSON.parse(localStorage.getItem('pantalla-negocio:ajustes') || '{}'));
    await paso('cambia el volumen y los precios del monitor desde el celular', async () => {
      await nueva('bajá el volumen de la tele'); await boton().waitFor(); await mirar('06-volumen'); await confirmar();
      await nueva('poné los precios del día en la tele'); await boton().waitFor(); await mirar('07-precios'); await confirmar();
      for (let i = 0; i < 30 && (await ajustes()).precios?.length !== 2; i += 1) await espera(200);
      const a = await ajustes(); assert.equal(a.volumen, 0.2); assert.equal(a.precios.length, 2); assert.ok(a.activas.includes('precios'));
    });
    await paso('saca una noticia', async () => { await nueva('no muestres la noticia de exportación'); await confirmar(); assert.deepEqual((await leer('pantalla_publicidad/ocultas')).ids, ['n2']); });
    await paso('crea una zona con barrios', async () => { await nueva('armá una zona nueva con Almagro y Balvanera'); await boton().waitFor(); await mirar('08-zona'); await confirmar(); const z = (await db.collection('pedidos_zonas').where('nombre', '==', 'Centro').get()).docs[0].data(); assert.deepEqual(z.dias, [1]); assert.equal(z.barrios.length, 2); });
    await paso('busca el mejor orden del recorrido', async () => { await nueva('buscá el mejor orden del lunes'); await confirmar(); assert.deepEqual((await leer('pedidos_recorridos/semana-1')).paradas.map((x) => x.id), ['cerca', 'lejos']); await mirar('09-orden'); });
    await paso('mueve una fila de una tabla', async () => { await nueva('poné el carré en la primera fila'); await confirmar(); assert.equal((await leer('tablas_precios/chica')).filas[0].valores[0], 'Carré'); });
    await tele.context().close();
  }
  await p.context().close();
}
await paso('compu: la misma boleta, para imprimir o bajar', async () => {
  await pagina({ viewport: { width: 1366, height: 860 } });
  await p.goto(REPARTO); await p.getByPlaceholder('Usuario').fill('gerente'); await p.getByPlaceholder('Clave').fill(CLAVE);
  await p.getByRole('button', { name: 'Ingresar', exact: true }).click(); await p.locator('.cinta-prueba').waitFor(); await p.locator('.fab-asistente').click();
  await p.locator('.as-chat textarea').first().fill('imprimí la boleta de Ana'); await p.keyboard.press('Enter');
  await p.getByRole('button', { name: 'Bajar PDF' }).waitFor(); await p.screenshot({ path: `${CAPTURAS}/compu-boleta.png` });
  const [baja] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Bajar PDF' }).click()]); assert.equal(readFileSync(await baja.path()).subarray(0, 4).toString(), '%PDF');
});
if (errores.length) console.log('Errores en la página:', [...new Set(errores)]);
await navegador.close();
process.exit(mal || errores.length ? 1 : 0);
