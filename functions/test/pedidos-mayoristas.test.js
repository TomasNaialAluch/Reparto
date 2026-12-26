// Formas reales de pedir de los clientes mayoristas (sin nombres ni datos personales).
import test from 'node:test';
import assert from 'node:assert/strict';
import { responder } from '../src/cerebro.js';
import { interpretarCambio, interpretarRespuesta } from '../src/compartido/interpretarRespuesta.js';
import { normalizarNombre } from '../src/compartido/nombres.js';

const mk = (nombre) => ({ id: nombre, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] });
const cortes = ['Carré', 'Pechito', 'Bondiola', 'Churrasquito', 'Ribs', 'Recorte', 'Papada', 'Patitas', 'Manitos'].map(mk);
const programacion = { activo: true, envios: [{ dias: [1, 2, 3, 4, 5, 6] }], dias: [1, 2, 3, 4, 5, 6] };
const MARTES_20 = new Date('2026-11-17T23:00:00Z');

const leer = (texto) => interpretarRespuesta(texto, cortes).renglones;
const resumen = (texto) => leer(texto).map((r) => `${r.cantidad} ${r.unidad} ${r.corte}${r.detalle ? ` (${r.detalle})` : ''}`);
const todoSeguro = (texto) => leer(texto).every((r) => r.seguridad === 'segura');
const hablar = (texto, entrada = {}, extra = {}) => responder(
  { canal: 'web', estado: 'menu', texto, ahora: MARTES_20, ...entrada },
  { cortes, programacion, ...extra }
);

const casos = [
  ['Para mañana \n8 karres \n6 pechitos chicos \n4 bondiolas \n3 kg de churraskito',
    ['8 u Carré', '6 u Pechito (chicos)', '4 u Bondiola', '3 kg Churrasquito']],
  ['Carre 9\nPechito4 chico\nBomdiola 12 chica\nChurrasquito 2k poca grasa',
    ['9 u Carré', '4 u Pechito (chico)', '12 u Bondiola (chica)', '2 kg Churrasquito (poca grasa)']],
  ['Hola \n150 churrasco \n5 pechos \n10 bondiolas \nGracias', ['150 kg Churrasquito', '5 u Pechito', '10 u Bondiola']],
  ['Hola 1 carre 1 pechito 5k d churrasquitos  5 recorte  2d papada.gracias',
    ['1 u Carré', '1 u Pechito', '5 kg Churrasquito', '5 kg Recorte', '2 kg Papada']],
  ['Hola para mañana \nBondiola 10', ['10 u Bondiola']],
  ['Buen día\n30 unidades de ribs\n2 cajas bondiolas\n4 kg de patitas de cerdo',
    ['30 u Ribs', '2 caja Bondiola', '4 kg Patitas']],
  ['Pechito 6 chico sin la punta\n3 lg de churraskito\n10 kilos manitos',
    ['6 u Pechito (chico, sin la punta)', '3 kg Churrasquito', '10 kg Manitos']],
];

for (const [texto, esperado] of casos) {
  test(`entiende: ${JSON.stringify(texto)}`, () => {
    assert.deepEqual(resumen(texto), esperado);
    assert.ok(todoSeguro(texto));
  });
}

test('lo dudoso no se adivina', () => {
  for (const t of ['120 /140 churrasco', '5 matambre', '10 bondiolas\nTenes todo?', '8 carre para el viernes']) {
    assert.equal(todoSeguro(t), false, t);
  }
});

test('un pedido con unidades que pesa más de 50 kg entra como mayorista', async () => {
  const anotado = await hablar('8 carre\n8 bondiola\n4 kg churrasquito');
  const r = await hablar('1', { estado: anotado.estado, pendiente: anotado.pendiente });
  assert.equal(r.estado, 'confirmando');
  assert.equal(r.pendiente.kg, 64);
  assert.deepEqual(r.pendiente.renglones, ['8 Carré', '8 Bondiola', '4 kg Churrasquito']);
});

test('con unidades y sin días asignados, elegir envío con 50 kg o más pasa a una persona', async () => {
  const sin = { programacion: undefined };
  const anotado = await hablar('10 carre', {}, sin);
  const r = await hablar('1', { estado: anotado.estado, pendiente: anotado.pendiente }, sin);
  const envio = await hablar('2', { estado: r.estado, pendiente: r.pendiente }, sin);
  assert.equal(envio.estado, 'direccion');
  const dir = await hablar('Belgrano 450, Ituzaingó', { estado: envio.estado, pendiente: envio.pendiente }, sin);
  assert.equal(dir.accion.motivo, 'envio');
});

test('interpretarCambio reconoce cambios y no confunde un pedido común', () => {
  const ver = (t) => { const c = interpretarCambio(t, cortes); return c && `${c.accion} ${c.renglon.cantidad} ${c.renglon.corte}`; };
  assert.equal(ver('Que sean 7 bondiolas'), 'cambiar 7 Bondiola');
  assert.equal(ver('Carre que sean 3'), 'cambiar 3 Carré');
  assert.equal(ver('Y 3 bondiolas'), 'agregar 3 Bondiola');
  assert.equal(ver('5 bondiolas también'), 'agregar 5 Bondiola');
  assert.equal(ver('Pechito no'), 'quitar null Pechito');
  assert.equal(ver('8 carre\n5 bondiola'), null);
  assert.equal(ver('8 carre'), null);
});

test('cambios antes de confirmar', async () => {
  let r = await hablar('10 carre\n6 pechitos');
  const seguir = async (t) => { r = await hablar(t, { estado: r.estado, pendiente: r.pendiente }); return r; };
  assert.deepEqual((await seguir('Que sean 11 carres')).pendiente.renglones, ['11 Carré', '6 Pechito']);
  assert.deepEqual((await seguir('Y 3 bondiolas')).pendiente.renglones, ['11 Carré', '6 Pechito', '3 Bondiola']);
  assert.deepEqual((await seguir('Pechito no')).pendiente.renglones, ['11 Carré', '3 Bondiola']);
  await seguir('1'); // está completo
  assert.deepEqual((await seguir('1')).accion.renglones, ['11 Carré', '3 Bondiola']);
});

test('un cambio ambiguo o sin pedido a la vista pasa a una persona', async () => {
  const r = await hablar('8 carre');
  const repetido = await hablar('Y 3 carres', { estado: r.estado, pendiente: r.pendiente });
  assert.equal(repetido.accion.motivo, 'cambio');
  for (const t of ['Que sean 7 bondiolas', 'Pechito no']) assert.equal((await hablar(t)).accion.motivo, 'cambio', t);
});
