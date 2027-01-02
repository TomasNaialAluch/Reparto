// Crear usuarios, cambiar claves y bloquear desde la app de gerentes, y lo mismo pidiéndoselo al asistente (celular y compu).
// La clave no puede aparecer en el chat, en lo que queda guardado en el aparato ni en lo que se le manda a la IA.
// Antes: lo mismo que prueba/cruce.mjs. Uso: npm run prueba:usuarios
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE } from './datos.mjs';
import { getFirestore, FieldValue } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { ejecutarAgente } from '../functions/agente.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const REPARTO = process.env.REPARTO || 'http://localhost:5173';
const TRINIDAD = process.env.TRINIDAD || 'http://localhost:4321';
const CAPTURAS = process.env.CAPTURAS || '/tmp/usuarios';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const ficha = async (u) => (await db.doc(`equipo/${u}@equipo.latrinidad.invalid`).get()).data();
const espera = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const NUEVA = 'camion-4821';
const OTRA = 'puente-7730';

const GUION = [
  [/usuario para Pedro/, { name: 'equipo_crear', datos: { nombre: 'Pedro Ruiz', permisos: ['chofer'] } }],
  [/olvidó la clave/, { name: 'equipo_clave', datos: { persona: 'Operario de prueba' } }],
];
const mandado = []; // todo lo que sale hacia la IA
const contestar = async (r) => {
  if (r.request().method() === 'OPTIONS') { await r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); return; }
  mandado.push(r.request().postData());
  const { mensajes, pantalla, vistas } = JSON.parse(r.request().postData()).data;
  const caso = GUION.find(([x]) => x.test(mensajes?.at(-1)?.texto))?.[1];
  let turno = 0;
  const crearModelo = () => ({ startChat: () => ({ sendMessage: async () => { turno += 1; const t = turno; return { response: { functionCalls: () => (t === 1 && caso ? [{ name: 'preparar_accion', args: { accion: caso.name, datos_json: JSON.stringify(caso.datos) } }] : []), text: () => 'Completá la tarjeta.' } }; } }) });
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
const sinClave = async (clave) => {
  const guardado = await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, window.location.href]));
  assert.ok(!guardado.includes(clave), 'la clave quedó guardada en el aparato');
  assert.ok(!mandado.join().includes(clave), 'la clave viajó a la IA');
};
const usuarios = async () => { await tocar('Más cosas'); await tocar('Usuarios del equipo'); await p.getByText('Chofer de prueba').waitFor(); };

await cargar();
for (const ancho of [[390, 780], [320, 640]]) {
  const u = `juan${ancho[0]}`; const nombre = ancho[0] === 390 ? 'Juan Gómez' : 'José Gómez';
  await celular('gerente', CLAVE, ancho);
  await paso(`${ancho[0]} px: crea un chofer tocando, sin el asistente`, async () => {
    await usuarios(); await mirar('01-lista');
    await tocar('Crear un usuario'); await p.getByLabel('Nombre', { exact: true }).fill(nombre);
    assert.equal(await p.getByLabel('Usuario para entrar').inputValue(), ancho[0] === 390 ? 'juan.gomez' : 'jose.gomez');
    await p.getByLabel('Usuario para entrar').fill(u);
    await tocar('Crear usuario'); await p.getByText('8 letras o números, o más.', { exact: false }).first().waitFor();
    assert.match(await p.locator('.fp__falta').textContent(), /qué va a hacer/);
    await p.getByRole('checkbox', { name: /^Chofer/ }).check(); await p.getByLabel(/^Clave/).fill(NUEVA);
    await p.getByRole('checkbox', { name: /Solo en su horario/ }).check(); await mirar('02-nuevo');
    await p.getByRole('checkbox', { name: /Solo en su horario/ }).uncheck();
    await tocar('Crear usuario'); await p.getByText('Listo, ya puede entrar').waitFor(); await mirar('03-creado');
    assert.deepEqual((await ficha(u)).permisos, ['chofer']);
    await sinClave(NUEVA);
  });
  await paso(`${ancho[0]} px: le cambia los datos, mira desde dónde entra, lo bloquea y lo habilita`, async () => {
    await tocar(new RegExp(nombre)); await mirar('04-persona');
    await tocar('Cambiar qué puede hacer'); await p.getByRole('checkbox', { name: /^Operario/ }).check(); await tocar('Guardar', true);
    await p.getByText('Cambios guardados').waitFor(); assert.deepEqual((await ficha(u)).permisos.sort(), ['chofer', 'kilos']);
    await tocar('Ver desde dónde entra'); await p.getByText('Todavía no entró').waitFor(); await p.goBack();
    await tocar('Bloquear', true); await mirar('05-bloquear'); await tocar('Sí, bloquear'); await p.getByText('Ya no puede entrar').waitFor();
    assert.equal((await ficha(u)).activo, false);
    await tocar('Habilitar de nuevo'); await p.getByText('Ya puede entrar de nuevo').waitFor(); assert.equal((await ficha(u)).activo, true);
    await p.goBack(); await p.getByText('Crear un usuario').waitFor();
  });
  await p.context().close();
}
await paso('el chofer nuevo entra con su usuario y su clave', async () => {
  await celular('juan390', NUEVA); await p.waitForURL('**/equipo**'); await p.getByText('Salir de mi cuenta').waitFor(); await p.context().close();
});
await paso('el gerente ve ese celular y le cierra la app', async () => {
  await celular('gerente', CLAVE); await usuarios(); await tocar(/Juan Gómez/); await tocar('Ver desde dónde entra');
  await tocar('Cerrarle la app acá'); await mirar('06-cerrar'); await tocar('Sí, cerrarla'); await p.getByText('Todavía no entró').waitFor();
});
await paso('celular: se lo pide al asistente y la clave la pone en la tarjeta', async () => {
  await p.goto(`${TRINIDAD}/equipo`); await tocar('Escribir', true); await p.locator('textarea:visible').fill('haceme un usuario para Pedro Ruiz, chofer'); await tocar('Mandar', true);
  await p.getByLabel(/^Clave/).waitFor(); assert.equal(await p.getByLabel('Usuario para entrar').inputValue(), 'pedro.ruiz');
  await p.getByLabel(/^Clave/).fill(NUEVA); await mirar('07-asistente'); await sinClave(NUEVA);
  await espera(650); await p.locator('.fp').getByRole('button', { name: 'Crear', exact: true }).click(); await p.getByText('Pasale el usuario y la clave en mano').waitFor(); await mirar('08-asistente-listo');
  assert.deepEqual((await ficha('pedro.ruiz')).permisos, ['chofer']); await sinClave(NUEVA); await p.context().close();
});
await paso('compu: cambia una clave con el asistente', async () => {
  await pagina({ viewport: { width: 1366, height: 860 } });
  await p.goto(REPARTO); await p.getByPlaceholder('Usuario').fill('gerente'); await p.getByPlaceholder('Clave').fill(CLAVE);
  await p.getByRole('button', { name: 'Ingresar', exact: true }).click(); await p.locator('.cinta-prueba').waitFor();
  await p.locator('.fab-asistente').click();
  await p.locator('.as-chat textarea').first().fill('el operario se olvidó la clave'); await p.keyboard.press('Enter');
  await p.getByLabel('Clave nueva').fill('corta'); await p.getByRole('button', { name: 'Cambiar la clave', exact: true }).click(); await p.locator('.fp__falta').waitFor();
  await p.getByLabel('Clave nueva').fill(OTRA); await p.screenshot({ path: `${CAPTURAS}/compu-clave.png` });
  await p.getByRole('button', { name: 'Cambiar la clave', exact: true }).click(); await p.getByText('Clave cambiada').waitFor(); await sinClave(OTRA);
  await p.context().close();
  await celular('operario', OTRA); await p.waitForURL('**/equipo**'); await p.getByText('Salir de mi cuenta').waitFor();
});
if (errores.length) console.log('Errores en la página:', [...new Set(errores)]);
await navegador.close();
process.exit(mal || errores.length ? 1 : 0);
