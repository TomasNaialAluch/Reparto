// Prueba de punta a punta de las ventas que manda el operario, con dos celulares de verdad (navegadores) y la base de esta compu:
// el operario vende y manda → al gerente le llega el aviso → corrige, pone precios y aprueba → la boleta queda hecha.
// Antes: npm run prueba:base y la página de La Trinidad (ver README-VERSION-DE-PRUEBA.md). Necesita Playwright.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cargar, CLAVE, hoy } from './datos.mjs';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const TRINIDAD = process.env.TRINIDAD || 'http://localhost:4321';
const CAPTURAS = process.env.CAPTURAS || '/tmp/ventas';
mkdirSync(CAPTURAS, { recursive: true });
const db = getFirestore();
const errores = [];
const abiertas = {};
let mal = 0;
const paso = async (nombre, fn) => {
  try { await fn(); console.log(`✓ ${nombre}`); } catch (e) {
    mal += 1; console.log(`✗ ${nombre}\n    ${String(e.message).split('\n').slice(0, 8).join('\n    ')}`);
    for (const [n, p] of Object.entries(abiertas)) await p.screenshot({ path: `${CAPTURAS}/falla-${mal}-${n}.png` }).catch(() => {});
  }
};
const navegador = await chromium.launch();
const abrir = async (quien, opciones = {}) => {
  const ctx = await navegador.newContext({ ...devices['Pixel 7'], locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires', ...opciones });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.on('pageerror', (e) => errores.push(`${quien}: ${e.message}`));
  abiertas[`${quien}${Object.keys(abiertas).length}`] = p;
  await p.goto(`${TRINIDAD}/cuenta`);
  await p.getByRole('button', { name: 'Entrar con mi mail y una clave' }).click();
  await p.locator('#form-entrar [name=mail]').fill(quien);
  await p.locator('#form-entrar [name=clave]').fill(CLAVE);
  await p.locator('#form-entrar [type=submit]').click();
  await p.waitForURL('**/equipo**');
  return p;
};
const boton = (p, name, exact = false) => p.getByRole('button', { name, exact });
const foto = async (p, n) => {
  // Nada se sale del ancho del celular.
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${n}: se sale de la pantalla`);
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${CAPTURAS}/${n}.png` });
};
const ventas = async () => (await db.collection('pedidos').where('origen', '==', 'operario').get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const hasta = async (fn) => { for (let i = 0; i < 40; i += 1) { if (await fn()) return; await new Promise((r) => { setTimeout(r, 200); }); } assert.ok(await fn()); };
const kilosDe = async (p, kg) => { await p.getByRole('textbox').fill(kg); await boton(p, 'Guardar').click(); };
const vender = async (p, [corte, kg], cliente) => {
  await boton(p, 'Vender a un cliente').click();
  await boton(p, corte).click();
  await kilosDe(p, kg);
  await boton(p, 'Seguir').click();
  await cliente();
  await boton(p, 'Mandar a facturación').click();
  await p.getByText('Ya le llegó al gerente').waitFor();
  await boton(p, 'Volver al inicio').click();
};

await cargar();
await db.doc('cortes/lomo').set({ nombre: 'Lomo', nombreNormalizado: 'lomo', activo: true, codigoFacturacion: 9 }); // sin precio en ninguna ficha
await db.doc('pedidos_config/vendedores').set({ lista: [{ id: 'v1', nombre: 'Vendedor de prueba', mercaderia: 'trinidad', ganancia: 'negocio' }] });
await db.doc('contactos/c-ana').update({ vendedorId: 'v1' });
const [op, ge, otro] = await Promise.all([abrir('operario'), abrir('gerente'), abrir('gerente', { viewport: { width: 320, height: 640 } })]);

await paso('operario: vende dos productos a un cliente, sin ver precios, y lo manda', async () => {
  await boton(op, 'Vender a un cliente').waitFor();
  await foto(op, '01-operario-inicio');
  await boton(op, 'Vender a un cliente').click();
  await foto(op, '02-que-lleva');
  await boton(op, 'Bondiola').click();
  await op.getByRole('textbox').fill('12,5'); await foto(op, '03-kilos');
  await boton(op, 'Guardar').click();
  await boton(op, 'Agregar otro producto').click();
  await op.getByRole('searchbox').fill('lom'); await boton(op, 'Lomo').click();
  await kilosDe(op, '4');
  await op.getByText('Lleva 16,5 kg').waitFor(); await foto(op, '04-lleva');
  await op.reload(); // se cierra la página en el medio: la venta sigue
  await op.getByText('Lleva 16,5 kg').waitFor();
  await boton(op, 'Seguir').click();
  await boton(op, 'Carnicería Ana').waitFor(); await foto(op, '05-para-quien');
  await boton(op, 'Carnicería Ana').click();
  await op.getByText('¿Está bien?').waitFor(); await foto(op, '06-esta-bien');
  assert.equal((await op.locator('body').innerText()).includes('$'), false);
  await boton(op, 'Mandar a facturación').click();
  await op.getByText('Ya le llegó al gerente').waitFor(); await foto(op, '07-listo');
  await boton(op, 'Volver al inicio').click();
  const [v] = await ventas();
  assert.equal(v.clienteId, 'c-ana'); assert.equal(v.fecha, hoy); assert.equal(v.boletaId, undefined);
  assert.equal(JSON.stringify(v).toLowerCase().includes('precio'), false);
  assert.equal((await db.collection('boletas_venta').get()).size, 0);
});

await paso('gerente: le llega solo, corrige kilos, pone el precio que falta y aprueba para venta local', async () => {
  await ge.getByText('Operario de prueba mandó 1 venta').waitFor(); await foto(ge, '08-gerente-aviso');
  await otro.getByText('Operario de prueba mandó 1 venta').waitFor();
  await ge.getByText('Operario de prueba mandó 1 venta').click();
  await boton(ge, 'Carnicería Ana').waitFor(); await foto(ge, '09-para-aprobar');
  await boton(ge, 'Carnicería Ana').click();
  await ge.getByText('Falta el precio').waitFor(); await foto(ge, '10-revisar');
  await boton(ge, 'Poner los precios que faltan').click();
  await ge.getByLabel('Precio por kilo').fill('15.000'); await foto(ge, '11-precio');
  await boton(ge, 'Guardar').click();
  await boton(ge, /Bondiola/).click();
  await ge.getByLabel('Kilos', { exact: true }).fill('12'); await boton(ge, 'Guardar').click();
  await ge.getByText('Bondiola: mandó 12,5 kg').waitFor();
  await ge.getByText('$ 168.000').waitFor(); // 12 × 9.000 + 4 × 15.000
  assert.equal(await boton(ge, 'Aprobar y hacer la boleta').isDisabled(), true);
  await ge.getByRole('checkbox').check();
  await boton(ge, 'Venta local').click();
  await ge.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await foto(ge, '12-aprobar');
  await boton(ge, 'Aprobar y hacer la boleta').click();
  await ge.getByText('quedó hecha por $ 168.000').waitFor();
  await boton(ge, 'Imprimirlo').waitFor(); await foto(ge, '13-imprimir');
  const [v] = await ventas();
  assert.equal(v.revision.estado, 'aprobada'); assert.equal(v.estado, 'entregado'); assert.equal(v.revision.enviado[0].kg, '12,5');
  const b = (await db.doc(`boletas_venta/${v.boletaId}`).get()).data();
  assert.equal(b.total, 168000); assert.equal(b.factura, null); assert.equal(b.pedidoId, v.id);
  assert.equal(b.vendedorId, 'v1'); assert.equal(b.canal, 'local'); // el vendedor sale de la ficha y el canal, de lo que eligió
  await hasta(async () => (await db.doc('contactos/c-ana').get()).data().precios.lomo?.precioKg === 15000);
  await boton(ge, 'Terminé').click();
  await ge.getByText('No hay ventas para aprobar.').waitFor();
});

await paso('operario: ve que se la aprobaron', async () => {
  await boton(op, 'Ver lo que vendí hoy').click();
  await op.getByText('Aprobada. Se la podés dar.').waitFor(); await foto(op, '14-lo-que-vendi');
  await boton(op, 'Volver').click();
});

await paso('nombre anotado a mano, a Consumidor final y para el reparto', async () => {
  await vender(op, ['Carré', '3'], async () => { await op.getByRole('searchbox').fill('Juan del kiosco'); await boton(op, 'No está: poner').click(); });
  await boton(ge, 'Juan del kiosco').click();
  await ge.getByText('anotó: Juan del kiosco').waitFor();
  await boton(ge, 'Poner los precios que faltan').click();
  await ge.getByLabel('Precio por kilo').fill('7000'); await boton(ge, 'Guardar').click();
  await boton(ge, 'Al reparto').click();
  await ge.locator('[aria-pressed=true]', { hasText: 'Reparto 1' }).waitFor(); await foto(ge, '15-al-reparto');
  await boton(ge, 'Aprobar y hacer la boleta').click();
  await ge.getByText('quedó hecha por $ 21.000').waitFor();
  const v = (await ventas()).find((x) => x.cliente === 'Juan del kiosco');
  assert.equal(v.repartoId, 'reparto-hoy'); assert.equal(v.estado, 'armado');
  const b = (await db.doc(`boletas_venta/${v.boletaId}`).get()).data();
  assert.equal(b.clienteNombre, 'Consumidor final'); assert.ok(b.clienteId); assert.equal(b.canal, 'reparto');
  await boton(ge, 'Terminé').click();
});

await paso('si el operario corrige mientras el gerente revisa, no se aprueba lo viejo; y dos gerentes no la hacen dos veces', async () => {
  await vender(op, ['Pechito', '5'], () => boton(op, 'Parrilla Beto').click());
  for (const p of [ge, otro]) {
    if (p === otro) await p.getByText('mandó 1 venta').click();
    await boton(p, 'Parrilla Beto').click(); await boton(p, 'Venta local').click();
  }
  await foto(otro, '16-chico-320');
  const v = (await ventas()).find((x) => x.cliente === 'Parrilla Beto');
  await boton(op, 'Cargar los kilos de los pedidos').click();
  await boton(op, 'Listos').click();
  await op.getByRole('button', { name: /Parrilla Beto/ }).last().click();
  await boton(op, 'Pechito').click(); await kilosDe(op, '6');
  await ge.getByText('Cambiaron esta venta recién.').waitFor();
  await boton(ge, 'Ver lo nuevo').click(); await ge.getByText('$ 48.000').first().waitFor();
  await boton(ge, 'Venta local').click();
  await otro.getByText('Cambiaron esta venta recién.').waitFor(); await boton(otro, 'Ver lo nuevo').click(); await boton(otro, 'Venta local').click();
  await Promise.all([ge, otro].map((p) => boton(p, 'Aprobar y hacer la boleta').click()));
  await hasta(async () => (await db.doc(`pedidos/${v.id}`).get()).data().boletaId);
  await ge.waitForTimeout(1500);
  assert.equal((await db.collection('boletas_venta').where('pedidoId', '==', v.id).get()).size, 1);
});

await paso('kilos: seis pesadas son un solo aviso por pedido, y marca lo que no coincide', async () => {
  await op.goto(`${TRINIDAD}/equipo?ver=kilos&pedido=p-ana`);
  await op.getByRole('button', { name: /20 kg Bondiola/ }).click(); await kilosDe(op, '205');
  await boton(op, 'Sí, está bien').click();
  await op.getByText('Pidió: 10 kg Pechito').waitFor(); await kilosDe(op, '10');
  await op.getByText('Listo: está todo pesado.').waitFor();
  await ge.goto(`${TRINIDAD}/equipo`);
  await ge.getByText(/Kilos nuevos en 2 pedidos/).click();
  await ge.getByText('No coincide con lo que pidió').waitFor();
  assert.equal(await ge.locator('.ce-tarjeta', { hasText: 'Carnicería Ana' }).count(), 1);
  await foto(ge, '17-kilos-de-hoy');
  await boton(ge, 'Volver').click();
  await ge.locator('.celu').waitFor(); assert.equal(await ge.locator('.gv-aviso').count(), 0);
});

await paso('gerente: borra una venta que no va', async () => {
  await op.goto(`${TRINIDAD}/equipo`);
  await vender(op, ['Matambre', '2'], () => boton(op, 'Consumidor final').click());
  await ge.getByText('mandó 1 venta').click(); await boton(ge, 'Consumidor final').click();
  await boton(ge, 'Borrar esta venta').click(); await foto(ge, '18-borrar'); await boton(ge, 'Sí, borrarla').click();
  await ge.getByText('No hay ventas para aprobar.').waitFor();
  assert.equal((await ventas()).some((v) => v.revision.estado === 'pendiente'), false);
});

await navegador.close();
if (errores.length) { mal += 1; console.log('Errores en las páginas:', [...new Set(errores)].join('\n')); }
console.log(mal ? `${mal} con problemas` : 'Todo bien');
process.exit(mal ? 1 : 0);
