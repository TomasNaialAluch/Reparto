// La app de gerentes en el celular, de punta a punta con la base de prueba: pedidos dictados, grilla, kilos que se guardan solos
// (también si se corta la señal), la pantalla del negocio y varias charlas a la vez. En 390 y en 320 px de ancho.
// Antes: npm run prueba:base y la página de La Trinidad (ver README-VERSION-DE-PRUEBA.md). Necesita Playwright.
// La IA es un guion, pero contesta de a partes como la de verdad, y las herramientas son las del servidor.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE, hoy } from './datos.mjs';
import { getFirestore, FieldValue } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { ejecutarAgente } from '../functions/agente.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const TRINIDAD = process.env.TRINIDAD || 'http://localhost:4321';
const CAPTURAS = process.env.CAPTURAS || '/tmp/gerentes';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const leer = async (ruta) => (await db.doc(ruta).get()).data();
const delDia = async (c) => (await db.collection(c).where('fecha', '==', hoy).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const espera = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const hasta = async (fn, que) => { for (let i = 0; i < 40; i += 1) { if (await fn()) return; await espera(200); } assert.fail(`No pasó: ${que}`); };

const DICTADO = { name: 'proponer_pedidos', args: { pedidos: [
  { cliente: 'Carnicería Ana', renglones: ['12 kg Carré'] }, { cliente: 'beto', renglones: ['30 kg Bondiola', '8 kg Pechito'] },
  { cliente: 'Almacén', renglones: ['5 kg Matambre'], notas: 'Lo pasa a buscar' }, { cliente: 'Kiosco Luz', renglones: ['3 kg Carré'] },
] } };
const GUION = [
  [/también/, { llamadas: [{ name: 'proponer_pedidos', args: { pedidos: [{ cliente: 'Verdulería Sol', renglones: ['4 kg Bondiola'] }] } }], texto: 'Lo sumé a la lista.' }],
  [/estos pedidos/, { llamadas: [DICTADO], texto: 'Ahí están. Elegí a qué reparto van.' }],
  [/en pantalla/, { llamadas: [{ name: 'cambiar_pantalla', args: { mostrar: 'pedidos', clientes: ['la ana'] } }], texto: 'Ya se ve en la pantalla.' }],
  [/pesó/, { llamadas: [{ name: 'anotar_kilos', args: { cliente: 'ana', kilos: [{ corte: 'pechito', kg: 9.8 }] } }], texto: 'Fijate si está bien y guardalo.' }],
  [/lento/, { llamadas: [], texto: 'Perdón por la demora.', demora: 4000 }],
  [/corta/, { corta: true }],
];
// Contesta como Firebase cuando se le pide de a partes: primero los avances, al final el resultado.
const ia = createServer(async (req, res) => {
  const permitir = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, permitir).end(); return; }
  let cuerpo = ''; for await (const x of req) cuerpo += x;
  const { mensajes, pantalla, vistas, despertar } = JSON.parse(cuerpo).data;
  if (despertar) { res.writeHead(200, { ...permitir, 'content-type': 'application/json' }).end('{"result":{"ok":true}}'); return; }
  const g = GUION.find(([r]) => r.test(mensajes.at(-1).texto))?.[1] || { llamadas: [], texto: 'No sé.' };
  res.writeHead(200, { ...permitir, 'content-type': 'text/event-stream' });
  res.flushHeaders();
  const decir = (x) => res.write(`data: ${JSON.stringify(x)}\n\n`);
  let turno = 0;
  const crearModelo = () => ({ startChat: () => ({ sendMessage: async () => { turno += 1; const t = turno; await espera(g.demora || 700); return { response: { functionCalls: () => (t === 1 ? g.llamadas || [] : []), text: () => g.texto } }; } }) });
  if (g.corta) { res.destroy(); return; }
  const r = await ejecutarAgente({ db, FieldValue, uid: 'u', mensajes, pantalla, vistas, permisos: ['gerente'], crearModelo, soloLectura: true, alAvanzar: (message) => decir({ message }) });
  decir({ result: r }); res.end();
}).listen(7777);

const navegador = await chromium.launch();
let mal = 0; let p; const errores = [];
const paso = async (nombre, fn) => {
  const t = Date.now();
  try { await fn(); console.log(`✓ ${nombre} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) {
    mal += 1; console.log(`✗ ${nombre}\n    ${String(e.message).split('\n').slice(0, 9).join('\n    ')}`);
    await p.screenshot({ path: `${CAPTURAS}/falla-${mal}.png` }).catch(() => {});
  }
};
const entrar = async (ancho, alto) => {
  const ctx = await navegador.newContext({ viewport: { width: ancho, height: alto }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
  p = await ctx.newPage(); p.setDefaultTimeout(9000);
  p.on('pageerror', (e) => errores.push(e.message));
  await p.route('**/chatAsistente', (r) => r.continue({ url: 'http://127.0.0.1:7777/' }));
  await p.goto(`${TRINIDAD}/cuenta`);
  await p.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
  await p.locator('#form-entrar [name=mail]').fill('gerente'); await p.locator('#form-entrar [name=clave]').fill(CLAVE);
  await p.locator('#form-entrar [type=submit]').click();
  await p.waitForURL('**/equipo**');
  await p.getByText('¿Qué querés hacer?').waitFor({ timeout: 30000 });
  return ctx;
};
const visible = () => p.locator('.celu__una:not([hidden])');
/** Como una persona: espera a que aparezca y a que pase la protección del doble toque. */
const tocar = async (nombre, exact = false) => { const b = p.getByRole('button', { name: nombre, exact }).filter({ visible: true }).first(); await b.waitFor(); await espera(650); await b.click(); };
const inicio = () => tocar('Volver al inicio');
const pedir = async (texto) => { await tocar('Escribir', true); await p.locator('textarea:visible').fill(texto); await tocar('Mandar', true); };
/** Foto, y que todo se lea y se pueda tocar: letra de 17 px o más, botones de 48 px o más, nada que se salga del costado. */
const mirar = async (nombre) => {
  await espera(500);
  await p.screenshot({ path: `${CAPTURAS}/${p.viewportSize().width}-${nombre}.png` });
  const fallas = await p.evaluate(() => {
    const f = []; const ancho = document.documentElement.clientWidth;
    for (const e of document.querySelectorAll('.celu *')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
      const que = `${e.tagName}.${e.className} "${(e.textContent || '').slice(0, 30)}"`;
      const px = parseFloat(getComputedStyle(e).fontSize);
      if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && px < 17) f.push(`letra ${px}: ${que}`);
      if (['BUTTON', 'SELECT', 'TEXTAREA'].includes(e.tagName) && r.height < 47.5) f.push(`alto ${Math.round(r.height)}: ${que}`);
      if (r.right > ancho + 1 || r.left < -1) f.push(`se sale ${Math.round(r.right)}: ${que}`);
    }
    return f;
  });
  assert.deepEqual([...new Set(fallas)].slice(0, 6), [], nombre);
};
const kilos = (que) => p.getByLabel(`Kilos de ${que}`).filter({ visible: true });

const recorrer = async (ancho, alto) => {
  await cargar();
  await db.doc('contactos/c-ana').update({ alias: ['la Ana'] });
  const ctx = await entrar(ancho, alto);
  console.log(`— ${ancho} px`);

  await paso('dicta varios pedidos, corrige tocando y van a un reparto nuevo', async () => {
    await mirar('01-inicio');
    await tocar('Anotar pedidos'); await mirar('02-anotar');
    await pedir('Ana 12 de carré, Beto 30 de bondiola y 8 de pechito, Almacén 5 de matambre, kiosco Luz 3 de carré');
    await p.getByText('Pedidos para guardar').waitFor();
    assert.equal(await p.getByText('Ahí están. Elegí').count(), 0, 'la tarjeta tiene que verse antes que el texto');
    await p.getByText('Ahí están. Elegí').waitFor();
    await mirar('03-dictados');
    assert.equal(await p.getByRole('button', { name: /^Guardar \d/ }).isDisabled(), true);
    await pedir('también Verdulería Sol, 4 de bondiola');
    await p.getByText('Lo sumé').waitFor();
    assert.equal(await visible().getByRole('checkbox').count(), 5);
    await p.getByRole('checkbox', { name: /Kiosco Luz/ }).click(); // ese no
    await espera(650); await p.getByRole('button', { name: 'Corregir', exact: true }).nth(1).click();
    await p.getByLabel('Producto 1').fill('32 kg Bondiola'); await mirar('04-corregir'); await tocar('Listo', true);
    await espera(650); await p.getByRole('radio', { name: /nuevo/ }).click();
    await mirar('05-reparto');
    await tocar(/^Guardar 4 pedidos en Reparto 2/);
    await p.getByText(/✔ Reparto 2/).waitFor();
    const [pedidos, repartos] = [await delDia('pedidos'), await delDia('pedidos_repartos')];
    const nuevo = repartos.find((r) => r.numero === 2);
    assert.deepEqual(pedidos.filter((x) => x.repartoId === nuevo.id).map((x) => `${x.cliente}: ${x.renglones.map((r) => r.texto).join(', ')}`).sort(),
      ['Almacén Sin Cuenta: 5 kg Matambre', 'Carnicería Ana: 12 kg Carré', 'Parrilla Beto: 32 kg Bondiola, 8 kg Pechito', 'Verdulería Sol: 4 kg Bondiola']);
    assert.equal(await visible().getByRole('checkbox').count(), 1); // Luz sigue ahí
    await espera(650); await p.getByRole('radio', { name: /Reparto 1/ }).click(); await espera(650); await p.getByRole('checkbox').first().click();
    await tocar(/^Guardar 1 pedido en Reparto 1/); await p.getByText('Pedidos guardados').waitFor();
    assert.equal((await delDia('pedidos')).find((x) => x.cliente === 'Kiosco Luz').repartoId, 'reparto-hoy');
    await mirar('06-guardados');
  });

  await paso('la grilla sale al instante, filtra por reparto y cada kilo se guarda solo', async () => {
    await inicio(); await tocar('Pedidos y kilos de hoy');
    await p.getByText('8 pedidos').waitFor(); await mirar('07-grilla');
    await p.getByLabel('Qué pedidos').selectOption('reparto-hoy'); await p.getByText('4 pedidos').waitFor();
    await tocar('Ver en lista'); await mirar('08-lista'); await tocar('Ver en grilla');
    await tocar(/Carnicería Ana.*Faltan 2/);
    await kilos('20 kg Bondiola').fill('20,5'); await mirar('09-pedido');
    await kilos('20 kg Bondiola').press('Enter'); // pasa al que sigue y guarda
    await p.getByText('✔ Guardado').first().waitFor();
    assert.equal(await kilos('10 kg Pechito').evaluate((e) => e === document.activeElement), true);
    await hasta(async () => (await leer('pedidos/p-ana')).renglones[0].kg === '20,5', 'kilo guardado');
    await kilos('10 kg Pechito').fill('98'); await kilos('10 kg Pechito').press('Enter');
    await p.getByText('¿Son 98 kg?').waitFor(); await mirar('10-raro');
    assert.ok(!(await leer('pedidos/p-ana')).renglones[1].kg);
    await tocar('Corregir', true); await kilos('10 kg Pechito').fill('9,5'); // y no toca nada más
    await hasta(async () => (await leer('pedidos/p-ana')).renglones[1].kg === '9,5', 'se guarda al dejar de escribir');
  });

  await paso('sin señal avisa, lo anota, y lo manda cuando vuelve aunque se cierre la app', async () => {
    await p.route('**/google.firestore.v1.Firestore/**', (r) => r.abort());
    await p.route('**/documents:*', (r) => r.abort());
    await kilos('10 kg Pechito').fill('9,7'); await kilos('10 kg Pechito').press('Enter');
    await p.getByText(/Todavía no se guardó/).waitFor({ timeout: 20000 }); await mirar('11-sin-senal');
    assert.equal((await leer('pedidos/p-ana')).renglones[1].kg, '9,5');
    await p.unroute('**/google.firestore.v1.Firestore/**'); await p.unroute('**/documents:*');
    await p.reload(); await kilos('10 kg Pechito').waitFor({ timeout: 20000 });
    await hasta(async () => (await leer('pedidos/p-ana')).renglones[1].kg === '9,7', 'se manda al volver');
  });

  await paso('pasa varios pedidos juntos a otro reparto', async () => {
    await tocar('Volver a los pedidos'); await p.getByLabel('Qué pedidos').selectOption('');
    await tocar('Pasar pedidos a un reparto'); await espera(650); await p.getByRole('button', { name: /Kiosco Luz/ }).click(); await mirar('12-elegir');
    await tocar('Reparto 2'); await p.getByText(/✔ 1 pedido pasó a Reparto 2/).waitFor();
    assert.notEqual((await delDia('pedidos')).find((x) => x.cliente === 'Kiosco Luz').repartoId, 'reparto-hoy');
  });

  await paso('"en pantalla" lo muestra en el negocio y lo deja abierto en el celular, por su otro nombre', async () => {
    await inicio(); await pedir('mostrame en pantalla el pedido de la Ana');
    await p.getByText('2 pedidos').waitFor(); await tocar(/Carnicería Ana.*Listo/);
    await kilos('20 kg Bondiola').waitFor(); await p.getByText('Ya se ve en la pantalla').waitFor();
    assert.ok((await leer('pantallas/monitor')).pedidosIds.includes('p-ana'));
    await mirar('13-en-pantalla');
  });

  await paso('kilos dictados: quedan puestos y se guardan con un toque', async () => {
    await pedir('el pechito de Ana pesó 9,8');
    await p.getByText('Esto es lo que entendí').waitFor(); await mirar('14-kilos-dictados');
    assert.equal((await leer('pedidos/p-ana')).renglones[1].kg, '9,7');
    await tocar('Guardar estos kilos'); await hasta(async () => (await leer('pedidos/p-ana')).renglones[1].kg === '9,8', 'guardado');
  });

  await paso('dos charlas a la vez: una contesta mientras se usa la otra, y nada se pierde al volver o recargar', async () => {
    await inicio(); await pedir('algo lento'); await p.getByText('Un momento…').waitFor();
    await inicio(); await p.getByText('Contestando…').waitFor();
    await tocar(/Los pedidos de hoy/); await p.getByText('8 pedidos').waitFor();
    await p.goBack(); await p.getByText('Ya contestó').waitFor(); await mirar('15-abiertas');
    await p.reload(); await tocar(/Algo lento/); await p.getByText('Perdón por la demora').waitFor();
    await p.goBack(); await tocar('Más cosas'); await mirar('16-mas');
  });

  await paso('si se corta, lo dice claro y se puede seguir', async () => {
    await p.goBack(); await pedir('se corta'); await p.locator('.as-burbuja--error').waitFor(); await mirar('17-error');
  });

  await paso('al salir de la cuenta no queda nada en el celular', async () => {
    await inicio(); await tocar('Más cosas'); await tocar('Salir de mi cuenta'); await p.waitForURL('**/cuenta**');
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter((k) => /trinidad_|mireparto_asistente/.test(k))), []);
  });
  await ctx.close();
};
for (const [w, h] of (process.env.ANCHOS || '390x780,320x640').split(',').map((x) => x.split('x').map(Number))) await recorrer(w, h);
if (errores.length) console.log('Errores en la página:', [...new Set(errores)]);
await navegador.close(); ia.close();
process.exit(mal || errores.length ? 1 : 0);
