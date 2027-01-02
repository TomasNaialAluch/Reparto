import test from 'node:test';
import assert from 'node:assert/strict';
import { DECLARACIONES, ejecutarAgente, LEIBLES } from '../agente.js';
import { ACCIONES, PANTALLAS } from '../src/compartido/arbolApp.js';
import { permisosDe } from '../src/equipo.js';

const crearDb = (tablas) => {
  const snap = (c, id) => ({ id, exists: !!tablas[c]?.[id], data: () => structuredClone(tablas[c][id]) });
  const consulta = (c, filtros = []) => ({
    where: (k, _o, v) => consulta(c, [...filtros, [k, v]]), orderBy: () => consulta(c, filtros), limit: () => consulta(c, filtros),
    get: async () => { const docs = Object.keys(tablas[c] || {}).filter((id) => filtros.every(([k, v]) => tablas[c][id][k] === v)).map((id) => snap(c, id)); return { docs, size: docs.length, empty: !docs.length }; },
  });
  return { collection: (c) => ({ ...consulta(c), doc: (id) => ({ id, get: async () => snap(c, id) }) }) };
};
/** Corre una herramienta como si la pidiera el modelo. */
const correr = async (nombre, args = {}, { permisos = ['gerente'], tablas = {}, ...mas } = {}) => {
  let config; let contestado; let turno = 0;
  const crearModelo = (c) => { config = c; return { startChat: () => ({ sendMessage: async (entrada) => {
    turno += 1;
    if (turno === 1) return { response: { functionCalls: () => [{ name: nombre, args }], text: () => '' } };
    contestado = entrada[0].functionResponse.response.contenido;
    return { response: { functionCalls: () => [], text: () => 'ok' } };
  } }) }; };
  const r = await ejecutarAgente({ db: crearDb(tablas), crearModelo, permisos, uid: 'u', mensajes: [{ rol: 'user', texto: 'hola' }], soloLectura: true, ...mas });
  return { ...r, contestado, config, ofrecidas: config.functionDeclarations.map((d) => d.name) };
};

test('sin permisos no se ve ni se hace nada', async () => {
  for (const c of Object.keys(LEIBLES)) assert.match((await correr('consultar', { coleccion: c }, { permisos: [] })).contestado.error, /permiso/, c);
  assert.deepEqual((await correr('ver_mapa', {}, { permisos: [] })).contestado.secciones.filter((s) => s.pantallas.some((p) => !p.startsWith('inicio'))), []);
});

test('quien solo pesa no ve la semana, las deudas ni las facturas, tampoco buscando texto', async () => {
  const tablas = { gestion_semanal: { s: { cerrada: false, nota: 'secreto' } }, deudaPersonas: { d: { nombre: 'secreto' } }, facturacion_facturas: { f: { clienteNombre: 'secreto' } } };
  const permisos = ['kilos'];
  for (const [h, a] of [['semana_actual'], ['balance_semana'], ['saldos_deudas'], ['quien_debe'], ['consultar', { coleccion: 'facturacion_facturas' }], ['consultar', { coleccion: 'gestion_semanal' }], ['buscar_texto', { coleccion: 'deudaPersonas', texto: 'secreto' }], ['proponer_factura', {}], ['proponer_cambio', {}]]) {
    const r = await correr(h, a, { permisos, tablas });
    assert.ok(r.contestado.error, h);
    assert.ok(!JSON.stringify(r.contestado).includes('secreto'), h);
  }
  const r = await correr('listar_colecciones', {}, { permisos, tablas });
  assert.ok(!JSON.stringify(r.contestado).includes('gestion_semanal'));
  assert.ok(!r.ofrecidas.includes('semana_actual') && !r.ofrecidas.includes('proponer_factura') && r.ofrecidas.includes('preparar_accion'));
  assert.match(r.config.systemInstruction, /NO es gerente/);
});

test('el gerente puede todo: cada herramienta del árbol existe y cada pantalla se puede abrir', async () => {
  const nombres = DECLARACIONES.map((d) => d.name);
  ACCIONES.filter((a) => a.herramienta).forEach((a) => assert.ok(nombres.includes(a.herramienta), a.herramienta));
  for (const p of PANTALLAS.filter((x) => x.id !== 'celu')) {
    const r = await correr('abrir_pantalla', { ruta: p.ruta });
    assert.equal(r.acciones[0]?.ruta, p.ruta);
  }
  assert.equal((await correr('abrir_pantalla', { ruta: '/reparto' })).acciones[0].ruta, '/mi-reparto');
  assert.ok((await correr('abrir_pantalla', { ruta: 'https://otro.sitio' })).contestado.error);
  assert.ok((await correr('abrir_pantalla', { ruta: '/equipo' }, { permisos: ['kilos'] })).contestado.error);
});

test('el mapa se abre por ramas: primero lo grande, después solo lo pedido', async () => {
  const raiz = (await correr('ver_mapa')).contestado;
  assert.ok(raiz.secciones.length >= 4 && !JSON.stringify(raiz).includes('boleta_anular'));
  const pantalla = (await correr('ver_mapa', { rama: 'facturacion' })).contestado;
  assert.ok(pantalla.acciones.some((a) => a.id === 'boleta_anular') && pantalla.llevaA);
  const accion = (await correr('ver_mapa', { rama: 'boleta_anular' })).contestado;
  assert.ok(accion.datos.some((d) => d.dato === 'motivo') && accion.cuidado);
});

test('en el celular contesta corto y no ofrece abrir pantallas', async () => {
  const r = await correr('ver_mapa', {}, { pantalla: '/celu' });
  assert.ok(!r.ofrecidas.includes('abrir_pantalla'));
  assert.ok(!r.ofrecidas.includes('proponer_cambio'));
  assert.match(r.config.systemInstruction, /celular/);
});

test('la app de gerentes sí deja un botón para lo que necesita la pantalla grande', async () => {
  const r = await correr('abrir_pantalla', { ruta: '/libro-cheques' }, { pantalla: '/celu', vistas: true });
  assert.ok(r.ofrecidas.includes('abrir_pantalla') && !r.ofrecidas.includes('proponer_cambio'));
  assert.deepEqual(r.acciones.map((a) => [a.tipo, a.ruta]), [['abrir', '/libro-cheques']]);
});

test('las cuentas las hace el servidor', async () => {
  const c = (await correr('calcular', { renglones: [{ cantidad: 3, valor: 10000 }, { cantidad: 7, valor: 0.1 }, { valor: -500 }] })).contestado;
  assert.equal(c.total, 29500.7);
  const tablas = {
    deudaPersonas: { a: { nombre: 'Carlos' }, b: { nombre: 'Ana' } },
    deudaMovimientos: { 1: { personaId: 'a', tipo: 'suma', monto: 900, fecha: '2026-12-01' }, 2: { personaId: 'a', tipo: 'resta', monto: 200, fecha: '2026-12-02' } },
    gestion_semanal: { s: { cerrada: false, fechaInicio: '2026-12-28', mercaderia: [{ cortes: [{ corte: 'Nalga', kg: 10, precioKg: 80 }] }], gastos: [{ monto: 1000 }] } },
  };
  assert.deepEqual((await correr('saldos_deudas', { persona: 'carl' }, { tablas })).contestado.saldos.map((s) => [s.persona, s.saldo]), [['Carlos', 700]]);
  const [b] = (await correr('balance_semana', {}, { tablas })).contestado.semanas;
  assert.deepEqual([b.mercaderiaKg, b.mercaderiaCosto, b.gastos, b.gananciaEstimada], [10, 800, 1000, 24000]);
});

test('dólar: si no hay cotización lo dice, no la inventa', async () => {
  assert.equal((await correr('dolar_hoy', {}, { buscarDolar: async () => [{ nombre: 'Blue', compra: 1, venta: 2 }] })).contestado.cotizaciones[0].venta, 2);
  assert.ok((await correr('dolar_hoy', {}, { buscarDolar: async () => { throw new Error('caída'); } })).contestado.error);
});

test('permisosDe: los de la ficha activa; sin ficha o apagada no entra', async () => {
  const req = { auth: { token: { email: 'p@x.com', email_verified: true, firebase: { sign_in_provider: 'password' } } } };
  const con = (f) => ({ lista: [], leerSesion: async () => true, leerFicha: async () => f });
  assert.deepEqual((await permisosDe(req, con({ activo: true, permisos: ['kilos', 'inventado'] }))).permisos, ['kilos']);
  for (const f of [null, { activo: false, permisos: ['gerente'] }, { activo: true, permisos: [] }]) await assert.rejects(permisosDe(req, con(f)));
});

test('lo que usa el buscador de la lupita (decir, ir, seBusca) no se le manda a la IA', async () => {
  const una = ACCIONES.find((a) => a.id === 'cheque_crear');
  assert.ok(una.decir.length && una.ir.length);
  for (const rama of [undefined, 'plata', 'cheques', 'cheque_corregir', 'hoy', 'facturacion']) {
    const r = await correr('ver_mapa', rama ? { rama } : {});
    assert.ok(!r.contestado.error, rama);
    assert.doesNotMatch(JSON.stringify([r.contestado, r.config]), /"(decir|ir|seBusca)":|me dieron un cheque|cuánto me debe/, rama);
  }
});
