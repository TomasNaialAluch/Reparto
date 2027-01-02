// Prueba de punta a punta de lo que cruza de una app a otra, con navegadores de verdad y la base de prueba de esta compu:
// el operario pesa → el gerente hace la boleta y manda el comprobante → el cliente lo ve → el chofer entrega y cobra →
// el cliente ve la entrega → el gerente ve la plata. Y cada uno ve solo lo suyo.
// Antes: npm run prueba:base, npm run prueba y la página de La Trinidad (ver README-VERSION-DE-PRUEBA.md). Necesita Playwright.
// Lo único que no es de verdad es la IA: contesta un guion, pero las tarjetas las arma el servidor del asistente.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE, hoy } from './datos.mjs';
import { getFirestore, FieldValue } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { ejecutarAgente } from '../functions/agente.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const REPARTO = process.env.REPARTO || 'http://localhost:5173';
const TRINIDAD = process.env.TRINIDAD || 'http://localhost:4321';
const CAPTURAS = process.env.CAPTURAS || '/tmp/cruce';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const leer = async (ruta) => (await db.doc(ruta).get()).data();

let mal = 0;
const paso = async (nombre, fn) => {
  const t = Date.now();
  try { await fn(); console.log(`✓ ${nombre} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) {
    mal += 1; console.log(`✗ ${nombre}\n    ${String(e.message).split('\n').slice(0, 8).join('\n    ')}`);
    for (const [n, p] of Object.entries(abiertas)) await p.screenshot({ path: `${CAPTURAS}/falla-${mal}-${n}.png` }).catch(() => {});
    if (process.env.PARAR) { console.log([...new Set(errores)].map((x) => x.slice(0, 200)).join('\n')); process.exit(1); }
  }
};
const abiertas = {};
const bajados = {}; // qué archivos pidió cada uno
const errores = [];
const navegador = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const abrir = async (nombre, opciones = {}) => {
  const ctx = await navegador.newContext({ ...devices['Pixel 7'], locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', ...opciones });
  const p = await ctx.newPage();
  p.setDefaultTimeout(12000);
  bajados[nombre] = [];
  p.on('request', (r) => bajados[nombre].push(r.url()));
  p.on('pageerror', (e) => errores.push(`${nombre}: ${e.message}`));
  abiertas[nombre] = p;
  return p;
};
const COMPU = { viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined };
const entrar = async (p, usuario, ruta = '/') => {
  await p.goto(REPARTO + ruta);
  await p.getByPlaceholder('Usuario').fill(usuario);
  await p.getByPlaceholder('Clave').fill(CLAVE);
  await p.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await p.getByPlaceholder('Clave').waitFor({ state: 'detached' });
};
/** Por la página de La Trinidad, en el celular: es la misma puerta para clientes y equipo. */
const entrarEquipo = async (p, quien) => {
  await p.goto(`${TRINIDAD}/cuenta`);
  await p.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
  await p.locator('#form-entrar [name=mail]').fill(quien);
  await p.locator('#form-entrar [name=clave]').fill(CLAVE);
  await p.locator('#form-entrar [type=submit]').click();
  await p.waitForURL('**/equipo**');
};
const entrarCliente = async (p, quien) => {
  await p.goto(`${TRINIDAD}/cuenta`);
  await p.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
  await p.locator('#form-entrar [name=mail]').fill(`${quien}@ejemplo.com`);
  await p.locator('#form-entrar [name=clave]').fill(CLAVE);
  await p.locator('#form-entrar [type=submit]').click();
  await p.locator('[data-vista=inicio]').waitFor();
};
/** Lo recién aparecido ignora el toque medio segundo, para que nadie confirme sin querer: hay que esperar como una persona. */
const tocar = async (boton) => { await boton.waitFor(); await boton.page().waitForTimeout(800); await boton.click(); };
const foto = (p, n) => p.screenshot({ path: `${CAPTURAS}/${n}.png` });

/** La IA de guion: pide las herramientas de `llamadas` en orden y termina con `texto`. */
const conGuion = async (p, permisos, elegir) => {
  await p.route('**/chatAsistente', async (ruta) => {
    if (ruta.request().method() === 'OPTIONS') return ruta.continue();
    const { mensajes, pantalla, vistas, despertar } = ruta.request().postDataJSON().data;
    if (despertar) return ruta.continue();
    const { llamadas, texto } = elegir(mensajes.at(-1).texto);
    let turno = 0;
    const crearModelo = () => ({ startChat: () => ({ sendMessage: async () => { const l = llamadas[turno]; turno += 1; return { response: { functionCalls: () => (l ? [l] : []), text: () => texto } }; } }) });
    const r = await ejecutarAgente({ db, FieldValue, uid: 'u', mensajes, pantalla, permisos, crearModelo, soloLectura: true, vistas });
    // La app de gerentes lo pide de a partes; la compu, de una vez.
    const enPartes = /event-stream/.test(ruta.request().headers().accept || ''); const body = JSON.stringify({ result: r });
    return ruta.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: enPartes ? 'text/event-stream' : 'application/json', body: enPartes ? `data: ${body}\n\n` : body });
  });
};

await cargar();
const [ana, beto, operario, chofer, celu, compu] = await Promise.all([
  abrir('ana'), abrir('beto'), abrir('operario'),
  abrir('chofer', { geolocation: { latitude: -34.6601, longitude: -58.5102 }, permissions: ['geolocation'] }),
  abrir('gerente-celu'), abrir('gerente-compu', COMPU),
]);
await Promise.all([entrarCliente(ana, 'ana'), entrarCliente(beto, 'beto'), entrarEquipo(operario, 'operario'), entrarEquipo(chofer, 'chofer'), entrarEquipo(celu, 'gerente'), entrar(compu, 'gerente')]);

const SIN_PERMISO = 'No tenés permiso para esta pantalla';
const RUTAS = ['/facturacion', '/pedidos', '/hoy', '/reparto', '/entregas', '/operario', '/chofer', '/cuentas-clientes', '/pantalla-control', '/pantalla', '/celu', '/equipo'];
const PUEDE = { operario: ['/hoy', '/operario', '/pantalla'], chofer: ['/chofer'], factura: ['/facturacion'], reparto: ['/hoy', '/reparto', '/entregas'] };
// No depende de lo demás: va en paralelo para esperar menos.
const porRoles = paso('cada persona del equipo abre solo sus pantallas en Mi Reparto', async () => {
  await Promise.all(Object.entries(PUEDE).map(async ([quien, puede]) => {
    const p = await abrir(`${quien}-compu`, COMPU);
    await entrar(p, quien);
    for (const r of RUTAS) {
      await p.goto(REPARTO + r); await p.waitForTimeout(1500);
      assert.equal(await p.getByText(SIN_PERMISO).count() === 0, puede.includes(r), `${quien} en ${r}`);
      if (['/operario', '/chofer'].includes(r) && puede.includes(r)) await p.getByRole('link', { name: 'Abrir mi pantalla' }).waitFor();
      if (['/facturacion', '/hoy'].includes(r) && puede.includes(r)) await p.getByRole('button', { name: 'Asistente' }).waitFor();
      if (['/operario', '/chofer'].includes(r)) assert.equal(await p.locator('.fab-asistente').count(), 0, `${quien}: botón del asistente en ${r}`);
    }
  }));
});
await paso('operario: entra directo a lo suyo, pesa el pedido de Ana y cuenta la cámara', async () => {
  await operario.getByRole('button', { name: 'Cargar los kilos de los pedidos' }).click();
  await foto(operario, '1-operario');
  await operario.getByRole('button', { name: /Carnicería Ana/ }).click();
  await operario.getByRole('button', { name: /20 kg Bondiola/ }).click();
  await operario.getByRole('textbox').fill('20,5'); await operario.getByRole('button', { name: 'Guardar' }).click();
  await operario.getByText('Pidió: 10 kg Pechito').waitFor();
  await operario.getByRole('textbox').fill('10'); await operario.getByRole('button', { name: 'Guardar' }).click();
  await operario.getByText('Listo: está todo pesado.').waitFor();
  assert.deepEqual((await leer('pedidos/p-ana')).renglones.map((r) => r.kg), ['20,5', '10']);
  await operario.goto(`${TRINIDAD}/equipo?ver=camara`);
  await operario.getByRole('button', { name: 'Bondiola' }).click();
  await operario.getByRole('textbox').fill('120'); await operario.getByRole('button', { name: 'Guardar' }).click();
  await operario.getByText('Contados 1').waitFor();
  assert.equal((await leer('stock_real/bondiola')).kg, 120);
});

await paso('gerente en el celular: pasa el pedido a boleta con el asistente y manda el comprobante al chat', async () => {
  await conGuion(celu, ['gerente'], () => ({
    texto: 'Revisá la boleta y confirmala.',
    llamadas: [{ name: 'preparar_accion', args: { accion: 'pedido_a_boleta', datos_json: JSON.stringify({ pedido: 'p-ana', cliente: 'Carnicería Ana', renglones: [{ producto: 'Bondiola', kg: 20.5 }, { producto: 'Pechito', kg: 10 }] }) } }],
  }));
  await celu.getByRole('button', { name: /escribir/i }).click();
  await celu.locator('form textarea, form input').first().fill('Pasá a boleta el pedido de Carnicería Ana');
  await tocar(celu.getByRole('button', { name: 'Mandar', exact: true }));
  await tocar(celu.getByRole('button', { name: 'Confirmar' }));
  await tocar(celu.getByRole('button', { name: 'Mandarlo al chat de La Trinidad' }));
  await celu.getByText('¿Se lo mando?').waitFor();
  await foto(celu, '2-gerente-manda');
  await tocar(celu.getByRole('button', { name: 'Sí, mandar' }));
  await celu.getByText(/Ya está en el chat de/).waitFor();
  const p = await leer('pedidos/p-ana');
  assert.equal(p.boletaTotal, 20.5 * 9000 + 10 * 8000);
});

// No depende de lo demás. El micrófono es uno de mentira del navegador, y lo que se entendió es de guion.
const porVoz = paso('gerente en el celular: graba una nota de audio, lee lo que se entendió y lo manda', async () => {
  const p = await abrir('gerente-voz', { permissions: ['microphone'] });
  let audio = '';
  await p.route('**/interpretarAudio', async (ruta) => {
    if (ruta.request().method() === 'OPTIONS') return ruta.continue();
    audio = ruta.request().postDataJSON().data.audio;
    return ruta.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ result: { texto: '¿Cuánto me debe Ana?' } }) });
  });
  await conGuion(p, ['gerente'], (t) => ({ texto: `Me preguntaste: ${t}`, llamadas: [] }));
  await entrarEquipo(p, 'gerente');
  await tocar(p.getByRole('button', { name: 'Hablar' }));
  await p.getByText('Te escucho…').waitFor();
  await p.waitForTimeout(2000);
  await foto(p, '2-gerente-graba');
  await p.getByRole('button', { name: 'Ya terminé' }).click();
  await p.waitForFunction(() => document.querySelector('form textarea, form input')?.value === '¿Cuánto me debe Ana?');
  assert.ok(audio.length > 1000, 'no llegó el audio');
  await foto(p, '2-gerente-entendio');
  await tocar(p.getByRole('button', { name: 'Mandar', exact: true }));
  await p.getByText('Me preguntaste: ¿Cuánto me debe Ana?').waitFor();
});

await paso('cliente: le aparece el comprobante nuevo y lo abre; al otro cliente no', async () => {
  await ana.reload();
  await ana.getByRole('button', { name: /Tenés un comprobante nuevo/ }).waitFor();
  await foto(ana, '3-cliente-aviso');
  await ana.locator('#ir-nuevo').click();
  await ana.frameLocator('#comp-marco').getByText(/264\.500/).first().waitFor();
  await ana.waitForTimeout(1500);
  await foto(ana, '4-cliente-comprobante');
  await ana.locator('#comp-cerrar').click();
  await beto.reload(); await beto.locator('[data-vista=inicio]').waitFor();
  assert.equal(await beto.locator('#ir-nuevo').isVisible(), false);
  await beto.locator('#ir-comprobantes').click();
  await beto.locator('#comp-vacio').waitFor();
});

await paso('chofer: empieza el reparto y el cliente ve por dónde viene, sin saber quién maneja', async () => {
  await chofer.getByRole('button', { name: 'Empezar el reparto' }).click();
  await chofer.getByText('Se ve por dónde vas').waitFor();
  await foto(chofer, '5-chofer');
  await ana.locator('#ir-pedidos').click();
  await ana.getByRole('button', { name: 'Ver por dónde viene' }).click();
  await ana.getByText(/La camioneta estaba cerca de este punto/).waitFor();
  await ana.waitForTimeout(2500);
  await foto(ana, '6-cliente-mapa');
  assert.equal((await ana.content()).includes('Chofer de prueba'), false);
  await ana.locator('#mapa-cerrar').click();
});

await paso('chofer: entrega y cobra en efectivo; a Beto no lo encuentra', async () => {
  await chofer.getByRole('button', { name: /^Carnicería Ana/ }).click();
  await chofer.getByRole('button', { name: 'Ya lo entregué' }).click();
  await chofer.getByRole('button', { name: 'Sí, pagó todo' }).click();
  await chofer.getByRole('button', { name: 'En efectivo' }).click();
  await chofer.getByRole('button', { name: /^Parrilla Beto/ }).click();
  await chofer.getByRole('button', { name: 'No pude entregar' }).click();
  await chofer.getByText('Hechas 2').waitFor();
  await chofer.waitForTimeout(500);
  const p = await leer('pedidos/p-ana');
  assert.equal(p.entrega.estado, 'entregado'); assert.equal(p.cobros[0].monto, 264500);
});

await paso('cliente: ve "Entregado" y ya no puede seguir la camioneta; el otro ve que no se pudo', async () => {
  await ana.reload(); await ana.locator('#ir-pedidos').click();
  await ana.locator('#pedidos-lista').getByText('Entregado').waitFor();
  assert.equal(await ana.getByRole('button', { name: 'Ver por dónde viene' }).count(), 0);
  await foto(ana, '7-cliente-entregado');
  await beto.reload(); await beto.locator('#ir-pedidos').click();
  await beto.locator('#pedidos-lista').getByText('No se pudo entregar').waitFor();
  assert.equal((await beto.locator('#pedidos-lista').innerText()).includes('Bondiola'), false);
});

await paso('gerente en la compu: ve la entrega y el efectivo, y pasa los cobros a Mi Reparto con el asistente', async () => {
  await compu.goto(`${REPARTO}/entregas`);
  await compu.getByText('1 de 3').waitFor();
  await compu.getByText(/264\.500/).first().waitFor();
  await foto(compu, '8-gerente-entregas');
  await conGuion(compu, ['gerente'], (t) => ({ texto: 'Fijate y confirmá.', llamadas: [{ name: 'preparar_accion', args: { accion: /lista/.test(t) ? 'reparto_dia_a_lista' : 'cobros_a_lista', datos_json: '{"reparto":"reparto-hoy"}' } }] }));
  await compu.locator('.fab-asistente').click();
  for (const [i, t] of ['Armá la lista del reparto', 'Pasá los cobros del chofer a Mi Reparto'].entries()) {
    await compu.locator('.as-chat textarea, .as-chat input[type=text], .as-chat form input').first().fill(t);
    await compu.keyboard.press('Enter');
    await tocar(compu.getByRole('button', { name: 'Confirmar' }));
    await compu.getByText(/^✔ Listo: (armar la lista|pasar los cobros)/).nth(i).waitFor();
  }
  await foto(compu, '9-asistente-cobros');
  const [l] = (await db.collection('repartos').get()).docs.map((d) => d.data());
  assert.equal(l.clientes.find((c) => c.pedidoId === 'p-ana').paymentStatus, 'paid');
});

await paso('gerente: vincula una cuenta nueva y esa persona pasa a ver lo suyo', async () => {
  await compu.goto(`${REPARTO}/cuentas-clientes`);
  await compu.getByRole('button', { name: 'Vincular', exact: true }).click();
  await foto(compu, '10-cuentas');
  await compu.getByRole('button', { name: 'Vincular acá' }).first().click();
  await compu.getByText(/Vinculada a Almacén Sin Cuenta/).waitFor();
  const nueva = await abrir('nueva'); await entrarCliente(nueva, 'nueva');
  await nueva.locator('#ir-pedidos').click();
  await nueva.locator('#pedidos-lista').getByText('8 kg Carré').waitFor();
});

await paso('pantalla del negocio: se muestra la boleta desde el asistente, sin barra ni avisos', async () => {
  const monitor = await compu.context().newPage(); abiertas.monitor = monitor;
  await monitor.goto(`${REPARTO}/pantalla`); await monitor.waitForTimeout(1500);
  const id = (await leer('pedidos/p-ana')).boletaId;
  await compu.unroute('**/chatAsistente');
  await conGuion(compu, ['gerente'], () => ({ texto: 'Dale.', llamadas: [{ name: 'preparar_accion', args: { accion: 'pantalla_boleta', datos_json: JSON.stringify({ boleta: id }) } }] }));
  await compu.goto(`${REPARTO}/`); await compu.locator('.fab-asistente').click();
  await compu.locator('.as-chat textarea, .as-chat input[type=text], .as-chat form input').first().fill('Mostrá en la pantalla la boleta de Ana');
  await compu.keyboard.press('Enter');
  await tocar(compu.getByRole('button', { name: 'Confirmar' }).last());
  await monitor.getByText(/264\.500/).first().waitFor();
  assert.equal(await monitor.locator('.fab-asistente').count(), 0);
  await foto(monitor, '11-pantalla');
});

await paso('gerente en el celular: completa los kilos de un pedido y muestra la boleta en el monitor', async () => {
  const p = await abrir('gerente-planta'); await entrarEquipo(p, 'gerente');
  const boleta = (await leer('pedidos/p-ana')).boletaId;
  const antes = JSON.stringify(await leer('pantallas/monitor'));
  const pedir = async (texto, accion, datos) => {
    await p.unroute('**/chatAsistente').catch(() => {});
    await conGuion(p, ['gerente'], () => ({ texto: 'Dale.', llamadas: [{ name: 'preparar_accion', args: { accion, datos_json: JSON.stringify(datos) } }] }));
    await tocar(p.getByRole('button', { name: /escribir/i }));
    await p.locator('form textarea, form input').first().fill(texto);
    await tocar(p.getByRole('button', { name: 'Mandar', exact: true }));
    await tocar(p.getByRole('button', { name: 'Confirmar' }));
  };
  const hasta = async (listo) => { for (let i = 0; i < 40 && !(await listo()); i += 1) await p.waitForTimeout(200); assert.ok(await listo()); };
  await pedir('Completá lo de Almacén: carré 8,2', 'pedido_completar_kilos', { pedido: 'p-sin', kilos: [{ renglon: 'Carré', kg: 8.2 }] });
  await hasta(async () => Number(String((await leer('pedidos/p-sin')).renglones[0].kg).replace(',', '.')) === 8.2);
  await foto(p, '12-gerente-kilos');
  await tocar(p.getByRole('button', { name: 'Volver al inicio' }));
  await pedir('Mostrá la boleta de Ana en la pantalla', 'pantalla_boleta', { boleta });
  await hasta(async () => JSON.stringify(await leer('pantallas/monitor')) !== antes);
  await foto(p, '12-gerente-pantalla');
});

await paso('en el celular cada uno recibe solo su parte, y un cliente no baja nada del equipo', async () => {
  const DEL_MAPA = /mireparto-react\/src\/(compartido\/mapa|utils\/mapaCamioneta)\.js/; // los colores del mapa: lo único compartido que usa el cliente
  const deEquipo = (nombre) => bajados[nombre].filter((u) => /mireparto-react|\/src\/equipo\/|\/equipo/.test(u) && !DEL_MAPA.test(u));
  assert.deepEqual([...deEquipo('ana'), ...deEquipo('beto')], []);
  const tiene = (nombre, archivo) => bajados[nombre].some((u) => u.includes(`/src/equipo/${archivo}.jsx`));
  for (const [nombre, suyo] of [['operario', 'Operario'], ['chofer', 'Chofer'], ['gerente-celu', 'Gerente']]) {
    for (const archivo of ['Operario', 'Chofer', 'Gerente']) assert.equal(tiene(nombre, archivo), archivo === suyo, `${nombre} y ${archivo}`);
  }
  const factura = await abrir('factura-celu'); await entrarEquipo(factura, 'factura');
  await factura.getByText('Tu trabajo se hace en la compu.').waitFor();
  await factura.getByRole('button', { name: 'Salir de mi cuenta' }).click();
  await factura.getByRole('button', { name: 'Entrar con Google' }).waitFor();
  await beto.goto(`${TRINIDAD}/equipo`);
  await beto.getByText('Ahora no podés entrar.').waitFor();
});
await paso('un cliente no entra a Mi Reparto', async () => {
  const p = await abrir('intruso'); await entrar(p, 'ana@ejemplo.com');
  await p.getByText('Esta cuenta no tiene acceso').waitFor();
});

await porRoles;
await porVoz;
if (errores.length) console.log(`Errores de página:\n  ${[...new Set(errores)].join('\n  ')}`);
console.log(mal ? `\n${mal} paso(s) fallaron. Día: ${hoy}. Capturas en ${CAPTURAS}` : `\nTodo bien. Capturas en ${CAPTURAS}`);
await navegador.close();
process.exit(mal ? 1 : 0);
