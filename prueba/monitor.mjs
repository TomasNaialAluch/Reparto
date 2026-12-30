// Prueba del monitor del negocio con dos navegadores de verdad: el monitor en el local (con la cuenta que solo carga kilos) y
// el gerente en otro lado, hablándole al asistente. Hace falta la base de prueba y Mi Reparto (ver README-VERSION-DE-PRUEBA.md)
// y Playwright. Uso: npm run prueba:monitor. La IA es un guion; las herramientas, las tarjetas y las reglas son las de verdad.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE, hoy } from './datos.mjs';
import { getFirestore, FieldValue } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { ejecutarAgente } from '../functions/agente.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const REPARTO = process.env.REPARTO || 'http://localhost:5173';
const CAPTURAS = process.env.CAPTURAS || '/tmp/monitor';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
await cargar();

// Un día con varios pedidos, para que haya más de una hoja.
const r = (id, texto, kg = '') => ({ id, texto, kg, hecha: !!kg });
const MAS = [
  ['Carnicería Hermanos Díaz', 'reparto-hoy', [r('1', '30 kg Asado', '29,6'), r('2', '12 kg Vacío'), r('3', '8 kg Matambre'), r('4', '2 medias reses')]],
  ['Rotisería La Esquina', 'reparto-2', [r('1', '25 kg Pechito'), r('2', '10 kg Bola de lomo sin tapa, cortada para milanesas finas')], { notas: 'Separar en dos bolsas' }],
  ['Restaurante El Parral', 'reparto-2', [r('1', '18 kg Bondiola', '18,2'), r('2', '6 kg Entraña', '5,9')]],
  ['Almacén Don Pepe', null, [r('1', '5 kg Carré'), r('2', '5 kg Pechito'), r('3', '4 kg Costillitas')]],
  ['Hotel Plaza', 'reparto-2', [r('1', '40 kg Nalga'), r('2', '20 kg Peceto'), r('3', '15 kg Lomo'), r('4', '15 kg Cuadril'), r('5', '10 kg Colita')]],
  ['Pizzería Roma', null, [r('1', '12 kg Carne picada')]],
  ['Lucas · 11 5555-0109 (web)', null, [r('1', '9 kg Asado')], { origen: 'web' }],
];
await db.doc('pedidos_repartos/reparto-2').set({ fecha: hoy, numero: 2, descripcion: 'Zona norte' });
await Promise.all(MAS.map(([cliente, repartoId, renglones, mas], i) => db.doc(`pedidos/m${i}`).set({ fecha: hoy, cliente, clienteId: null, estado: 'pendiente', repartoId, renglones, creada: new Date(Date.now() + i * 1000).toISOString(), ...mas })));
const linea = (producto, kg, precioKg) => ({ producto, kg, precioKg, subtotal: kg * precioKg });
const boleta = (cliente, cuando, renglones, mas = {}) => { const total = renglones.reduce((s, x) => s + x.subtotal, 0); return { clienteNombre: cliente, clienteId: null, fecha: hoy, renglones, ajustes: [], subtotal: total, total, factura: null, createdAt: new Date(cuando), ...mas }; };
await db.doc('boletas_venta/vieja').set(boleta('Otro Cliente', '2026-01-02', [linea('Asado', 1, 1000)]));
await db.doc('boletas_venta/ultima').set(boleta('Carnicería Ana', Date.now(), [linea('Bondiola', 20, 9000), linea('Pechito', 10, 8000)], { ajustes: [{ tipo: 'saldoAnterior', motivo: 'debe', monto: 777777 }], aPagar: 1037777 }));

let mal = 0;
const errores = [];
const navegador = await chromium.launch();
const abrir = async (nombre, viewport, usuario, ruta) => {
  const ctx = await navegador.newContext({ viewport, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
  // Anota lo que se dice en voz alta.
  await ctx.addInitScript(() => { globalThis.__dicho = []; const s = globalThis.speechSynthesis; if (s) s.speak = (u) => globalThis.__dicho.push(u.text); });
  await ctx.route('https://huggingface.co/**', (r) => r.abort()); // sin bajar la voz: habla la del navegador, que es la que se anota
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
  await p.goto(REPARTO + ruta);
  await p.getByPlaceholder('Usuario').fill(usuario);
  await p.getByPlaceholder('Clave').fill(CLAVE);
  await p.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await p.getByPlaceholder('Clave').waitFor({ state: 'detached' });
  return p;
};
const [monitor, gerente] = await Promise.all([abrir('monitor', { width: 1920, height: 1080 }, 'operario', '/pantalla'), abrir('gerente', { width: 1366, height: 800 }, 'gerente', '/')]);
const foto = async (p, n) => { await p.waitForTimeout(1400); await p.screenshot({ path: `${CAPTURAS}/${n}.png` }); };
const paso = async (nombre, fn) => {
  try { await fn(); console.log(`✓ ${nombre}`); } catch (e) {
    mal += 1; console.log(`✗ ${nombre}\n    ${String(e.message).split('\n').slice(0, 6).join('\n    ')}`);
    await monitor.screenshot({ path: `${CAPTURAS}/falla-${mal}-monitor.png` }); await gerente.screenshot({ path: `${CAPTURAS}/falla-${mal}-gerente.png` });
  }
};

/** El gerente escribe en el chat; el guion dice qué herramientas pediría la IA. */
let guion = [];
await gerente.route('**/chatAsistente', async (ruta) => {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  if (ruta.request().method() === 'OPTIONS') return ruta.fulfill({ status: 204, headers });
  let turno = 0;
  const contestado = [];
  const crearModelo = () => ({ startChat: () => ({ sendMessage: async (x) => { if (Array.isArray(x)) contestado.push(x[0].functionResponse.response.contenido); const l = guion[turno]; turno += 1; return { response: { functionCalls: () => (l ? [{ name: l[0], args: l[1] }] : []), text: () => contestado.at(-1)?.error || contestado.at(-1)?.mensaje || 'Listo.' } }; } }) });
  const res = await ejecutarAgente({ db, FieldValue, uid: 'u', mensajes: ruta.request().postDataJSON().data.mensajes, permisos: ['gerente'], crearModelo, soloLectura: true });
  return ruta.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ result: JSON.parse(JSON.stringify(res)) }) });
});
const pedir = async (texto, ...llamadas) => {
  guion = llamadas;
  await gerente.locator('.as-chat textarea, .as-chat input[type=text], .as-chat form input').first().fill(texto);
  await gerente.keyboard.press('Enter');
};
const confirmar = async () => { const b = gerente.getByRole('button', { name: 'Confirmar' }).last(); await b.waitFor(); await gerente.waitForTimeout(800); await b.click(); };
const accion = (id, datos) => ['preparar_accion', { accion: id, datos_json: JSON.stringify(datos) }];
/** Nada queda cortado: todo lo que se escribe entra en su columna. */
const entra = async () => assert.deepEqual(await monitor.evaluate(() => {
  const fondo = document.querySelector('.pp-hoja').getBoundingClientRect().bottom;
  return [...document.querySelectorAll('.pp-bloque')].filter((b) => b.getBoundingClientRect().bottom > fondo + 1 || b.scrollWidth > b.clientWidth + 1).map((b) => b.innerText.slice(0, 60));
}), []);

await gerente.locator('.fab-asistente').click();
await paso('arranca en publicidad, sin ningún pedido a la vista', async () => {
  await monitor.locator('.pn').waitFor();
  assert.equal(await monitor.locator('.pp').count(), 0);
});
await paso('"mostrame en pantalla los pedidos de hoy": aparecen en el monitor', async () => {
  await pedir('Mostrame en pantalla los pedidos de hoy', ['cambiar_pantalla', { mostrar: 'pedidos' }]);
  await monitor.getByText('Pedidos para preparar').waitFor();
  await monitor.getByText('Carnicería Ana').waitFor();
  await gerente.getByText('Ya se ve en el monitor.').waitFor();
  assert.equal(await monitor.locator('.pn').count(), 0);
  assert.equal(await monitor.getByText(/5555|\$/).count(), 0);
  await foto(monitor, '1-pedidos'); await entra(); await foto(gerente, '1-chat');
});
await paso('todas las hojas entran, en monitor grande y en uno chico', async () => {
  for (const v of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }, { width: 1280, height: 1024 }]) {
    await monitor.setViewportSize(v); await monitor.waitForTimeout(700); await entra();
  }
  await monitor.setViewportSize({ width: 1920, height: 1080 });
  await monitor.getByText(/Hoja 2 de/).waitFor({ timeout: 20000 }); await foto(monitor, '1b-hoja-2'); await entra();
});
await paso('completar varios kilos con una sola confirmación: se ve solo en el monitor', async () => {
  await pedir('Completá Ana: bondiola 19,8 y pechito 10,1', accion('pedido_completar_kilos', { pedido: 'p-ana', kilos: [{ renglon: 'Bondiola', kg: 19.8 }, { renglon: 'Pechito', kg: 10.1 }] }));
  await confirmar();
  await monitor.locator('.pp-bloque--nuevo', { hasText: 'Carnicería Ana' }).getByText('29,9 kg').waitFor();
  await foto(monitor, '2-kilos'); await foto(gerente, '2-chat-kilos');
});
await paso('un pedido nuevo, un reparto nuevo y pasar un pedido a un reparto', async () => {
  await pedir('Creame un pedido de Beto', ['proponer_pedido', { cliente: 'Parrilla Beto', renglones: ['7 kg Vacío'] }]); await confirmar();
  await monitor.getByText('7 kg Vacío').waitFor();
  await pedir('Creame un reparto a la costa', ['proponer_reparto', { descripcion: 'A la costa', clientes: ['Pizzería Roma'] }]); await confirmar();
  await pedir('Mostrame los repartos', ['cambiar_pantalla', { mostrar: 'repartos' }]);
  await monitor.getByText('Reparto 3 · A la costa').waitFor();
  await pedir('Mandá Don Pepe al reparto 2', accion('pedido_a_reparto', { pedidos: ['m3'], reparto: 'reparto-2' })); await confirmar();
  await monitor.locator('.pp-bloque', { hasText: 'Zona norte' }).getByText('Almacén Don Pepe').waitFor();
  await foto(monitor, '3-repartos'); await entra();
});
await paso('un pedido solo, en grande', async () => {
  await pedir('Mostrame el de Hotel Plaza', ['cambiar_pantalla', { mostrar: 'pedidos', clientes: ['Hotel Plaza'] }]);
  await monitor.locator('.pp--sola').waitFor(); await foto(monitor, '4-un-pedido'); await entra();
});
await paso('un toque tapa los pedidos y vuelve la publicidad, también al recargar', async () => {
  await monitor.mouse.click(900, 600);
  await monitor.locator('.pn').waitFor(); await monitor.locator('.pp').waitFor({ state: 'detached' });
  await monitor.reload(); await monitor.locator('.pn').waitFor(); await monitor.waitForTimeout(1500);
  assert.equal(await monitor.locator('.pp').count(), 0);
  await monitor.mouse.click(900, 600); // el toque que activa la voz después de recargar
});
await paso('"mostrá la última y leela": el gerente ve de quién es y el total; el saldo no aparece', async () => {
  await pedir('Mostrá en pantalla la última factura y leela', ['consultar', { coleccion: 'boletas_venta', ordenarPor: 'createdAt', direccion: 'desc', limite: 1 }], accion('pantalla_boleta', { boleta: 'ultima' }));
  await gerente.getByText(/Carnicería Ana, total \$ 260\.000/).waitFor();
  assert.equal(await monitor.getByText('260.000').count(), 0); // todavía no confirmó
  await foto(gerente, '5-chat-boleta');
  await confirmar();
  await monitor.getByText('$ 260.000').first().waitFor();
  assert.equal(await monitor.getByText(/777|1\.037/).count(), 0);
  await monitor.waitForFunction(() => globalThis.__dicho.length > 0);
  const dicho = (await monitor.evaluate(() => globalThis.__dicho)).join(' ');
  assert.match(dicho, /Ana.*doscientos sesenta mil pesos/); assert.doesNotMatch(dicho, /777|1\.037|setecientos|treinta y siete/);
  await foto(monitor, '5-boleta');
});
await paso('"volvé a publicidad": la boleta se va, y al recargar no se vuelve a leer', async () => {
  await pedir('Volvé a publicidad', ['cambiar_pantalla', { mostrar: 'publicidad' }]);
  await monitor.getByText('$ 260.000').first().waitFor({ state: 'detached' });
  await foto(monitor, '6-publicidad');
  await monitor.reload(); await monitor.locator('.pn').waitFor(); await monitor.waitForTimeout(1500);
  assert.equal(await monitor.getByText('260.000').count(), 0);
  assert.doesNotMatch((await monitor.evaluate(() => globalThis.__dicho)).join(' '), /Boleta|Ana/); // la publicidad sí habla
});
await paso('con el monitor cerrado no se manda la boleta', async () => {
  await db.doc('pantallas/presencia').set({ vistaEn: new Date(Date.now() - 3600_000) });
  await pedir('Mostrá la última', accion('pantalla_boleta', { boleta: 'ultima' })); await confirmar();
  await gerente.getByText(/no está abierta/).first().waitFor();
  assert.equal(await monitor.getByText('260.000').count(), 0);
});
if (errores.length) { mal += 1; console.log('Errores en la página:', [...new Set(errores)].join('\n')); }
await navegador.close();
console.log(mal ? `Fallaron ${mal}` : 'Todo bien');
process.exit(mal ? 1 : 0);
