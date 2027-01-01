import test from 'node:test';
import assert from 'node:assert/strict';
import { DECLARACIONES, ejecutarAgente } from '../agente.js';
import { crearPantalla } from '../src/pantallaAsistente.js';

const HOY = '2026-12-30';
const base = (mas = {}) => {
  const t = {
    pedidos: { p1: { fecha: HOY, cliente: 'Carnicería Ana' }, p2: { fecha: HOY, cliente: 'Parrilla Beto' }, p3: { fecha: HOY, cliente: 'Parrilla Norte' } },
    pedidos_repartos: { g1: { fecha: HOY, numero: 1, descripcion: 'A la ciudad' }, g2: { fecha: HOY, numero: 2 } },
    pantallas: { presencia: { vistaEn: new Date() } }, ...mas,
  };
  const db = { collection: (c) => {
    const q = (f = []) => ({ where: (k, _o, v) => q([...f, [k, v]]), limit: () => q(f), get: async () => ({ docs: Object.entries(t[c] || {}).filter(([, d]) => f.every(([k, v]) => d[k] === v)).map(([id, d]) => ({ id, data: () => d })) }) });
    return { ...q(), doc: (id) => ({ get: async () => ({ exists: !!t[c]?.[id], data: () => t[c][id] }), set: async (d) => { (t[c] ||= {})[id] = d; } }) };
  } };
  return { t, db, fn: crearPantalla({ db, hoy: HOY }).cambiar_pantalla };
};

test('pedidos de hoy, un reparto, un cliente, publicidad', async () => {
  const { t, fn } = base();
  assert.equal((await fn({ mostrar: 'pedidos' })).pantallaAbierta, true);
  assert.deepEqual([t.pantallas.monitor.modo, t.pantallas.monitor.vista, t.pantallas.monitor.fecha], ['planta', 'pedidos', HOY]);
  await fn({ mostrar: 'repartos', reparto: '2' });
  assert.deepEqual([t.pantallas.monitor.vista, t.pantallas.monitor.repartoId], ['pedidos', 'g2']);
  await fn({ mostrar: 'pedidos', reparto: 'ciudad' });
  assert.equal(t.pantallas.monitor.repartoId, 'g1');
  await fn({ mostrar: 'pedidos', clientes: ['ana'] });
  assert.deepEqual(t.pantallas.monitor.pedidosIds, ['p1']);
  await fn({ mostrar: 'publicidad' });
  assert.equal(t.pantallas.monitor.modo, 'publicidad');
  assert.ok(!('pedidosIds' in t.pantallas.monitor));
});

test('si hay duda o no existe, pregunta y no toca la pantalla', async () => {
  const { t, fn } = base();
  for (const a of [{ mostrar: 'pedidos', clientes: ['parrilla'] }, { mostrar: 'pedidos', clientes: ['zzz'] }, { mostrar: 'pedidos', reparto: '7' }, { mostrar: 'pedidos', fecha: '2026-12-29' }, { mostrar: 'pedidos', fecha: 'ayer' }, { mostrar: 'boleta' }, {}]) {
    assert.ok((await fn(a)).error, JSON.stringify(a));
  }
  assert.equal(t.pantallas.monitor, undefined);
});

test('avisa si el monitor no está abierto', async () => {
  const { fn } = base({ pantallas: {} });
  const r = await fn({ mostrar: 'pedidos' });
  assert.equal(r.pantallaAbierta, false);
  assert.match(r.mensaje, /no está abierto/);
});

test('solo un gerente la maneja, también desde el celular', async () => {
  assert.ok(DECLARACIONES.some((d) => d.name === 'cambiar_pantalla'));
  for (const [permisos, puede] of [[['gerente'], true], [['kilos', 'reparto', 'facturar', 'chofer'], false]]) {
    const { t, db } = base();
    let turno = 0; let ofrecidas;
    const crearModelo = (c) => { ofrecidas = c.functionDeclarations.map((d) => d.name); return { startChat: () => ({ sendMessage: async () => { turno += 1; return { response: { functionCalls: () => (turno === 1 ? [{ name: 'cambiar_pantalla', args: { mostrar: 'apagada' } }] : []), text: () => 'ok' } }; } }) }; };
    await ejecutarAgente({ db, crearModelo, permisos, uid: 'u', pantalla: '/celu', mensajes: [{ rol: 'user', texto: 'apagá' }], soloLectura: true });
    assert.deepEqual([ofrecidas.includes('cambiar_pantalla'), t.pantallas.monitor?.modo === 'apagada'], [puede, puede]);
  }
});

test('lo que va a la pantalla del negocio también se avisa, para dejarlo en el celular', async () => {
  const { db } = base(); const vistos = [];
  const fn = crearPantalla({ db, hoy: HOY, alMostrar: (v) => vistos.push(v) }).cambiar_pantalla;
  await fn({ mostrar: 'pedidos', clientes: ['ana'] }); await fn({ mostrar: 'publicidad' });
  assert.equal(vistos.length, 1);
  assert.deepEqual(vistos[0].pedidosIds, ['p1']);
});
