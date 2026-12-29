import test from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarAgente } from '../agente.js';

// Base falsa mínima: solo lo que usan proponer_mercaderia y proponer_factura.
const crearDb = (tablas) => {
  const snap = (col, id) => ({ id, exists: !!tablas[col]?.[id], data: () => JSON.parse(JSON.stringify(tablas[col][id])) });
  return {
    tablas,
    collection: (col) => ({
      limit: () => ({ get: async () => { const docs = Object.keys(tablas[col] || {}).map((id) => snap(col, id)); return { docs, size: docs.length, empty: !docs.length }; } }),
      doc: (id) => ({ id, get: async () => snap(col, id) }),
    }),
  };
};

// Modelo falso: llama una herramienta y devuelve lo que ella contestó.
const correr = async (db, nombre, args) => {
  let respuestaHerramienta;
  let turno = 0;
  const crearModelo = () => ({
    startChat: () => ({
      sendMessage: async (entrada) => {
        turno += 1;
        if (turno === 1) return { response: { functionCalls: () => [{ id: '1', name: nombre, args }], text: () => '' } };
        respuestaHerramienta = entrada[0].functionResponse.response.contenido;
        return { response: { functionCalls: () => [], text: () => 'ok' } };
      },
    }),
  });
  const r = await ejecutarAgente({ db, crearModelo, uid: 'u', mensajes: [{ rol: 'user', texto: 'hola' }], soloLectura: true });
  return { ...r, respuestaHerramienta };
};

const contactos = {
  p1: { nombre: 'Frigorífico Sur', roles: { proveedor: true }, activo: true },
  p2: { nombre: 'Carnes Norte', roles: { proveedor: true }, alias: ['norte'], activo: true },
  p3: { nombre: 'Carnes Norte Chico', roles: { proveedor: true }, activo: true },
  c1: { nombre: 'Kiosco Ana', roles: { cliente: true }, activo: true },
};

test('mercadería: arma una tarjeta con el proveedor real y no escribe nada', async () => {
  const db = crearDb({ contactos });
  const r = await correr(db, 'proponer_mercaderia', { proveedor: 'frigorifico sur', fecha: '2026-12-29', lineas: [{ corte: 'Lomo', kg: 12.5 }, { corte: 'Vacío', kg: 8 }] });
  assert.equal(r.respuestaHerramienta.ok, true);
  assert.equal(r.acciones.length, 1);
  const a = r.acciones[0];
  assert.equal(a.tipo, 'app');
  assert.equal(a.kind, 'mercaderia');
  assert.equal(a.datos.proveedorId, 'p1');
  assert.equal(a.datos.proveedor, 'Frigorífico Sur');
  assert.deepEqual(a.datos.lineas, [{ texto: 'Lomo', kg: 12.5 }, { texto: 'Vacío', kg: 8 }]);
  assert.deepEqual(Object.keys(db.tablas), ['contactos']);
});

test('mercadería: pregunta en vez de inventar (proveedor inexistente, ambiguo, kilos o fecha inválidos)', async () => {
  const db = crearDb({ contactos });
  const sinProv = await correr(db, 'proponer_mercaderia', { proveedor: 'Zeta', lineas: [{ corte: 'Lomo', kg: 5 }] });
  assert.match(sinProv.respuestaHerramienta.error, /No encuentro/);
  const ambiguo = await correr(db, 'proponer_mercaderia', { proveedor: 'carnes norte', lineas: [{ corte: 'Lomo', kg: 5 }] });
  assert.equal(ambiguo.acciones.length, 1); // "Carnes Norte" coincide exacto: no es ambiguo
  const ambiguo2 = await correr(db, 'proponer_mercaderia', { proveedor: 'carnes', lineas: [{ corte: 'Lomo', kg: 5 }] });
  assert.match(ambiguo2.respuestaHerramienta.error, /varios/);
  assert.equal(ambiguo2.acciones.length, 0);
  for (const lineas of [[{ corte: 'Lomo', kg: 0 }], [{ corte: 'Lomo', kg: -3 }], [{ corte: 'Lomo', kg: 99999 }], [{ corte: '', kg: 3 }], []]) {
    const r = await correr(db, 'proponer_mercaderia', { proveedor: 'Frigorífico Sur', lineas });
    assert.ok(r.respuestaHerramienta.error);
    assert.equal(r.acciones.length, 0);
  }
  const fecha = await correr(db, 'proponer_mercaderia', { proveedor: 'Frigorífico Sur', fecha: '29/12', lineas: [{ corte: 'Lomo', kg: 5 }] });
  assert.match(fecha.respuestaHerramienta.error, /fecha/);
});

const boleta = (extra = {}) => ({ clienteId: 'c1', clienteNombre: 'Kiosco Ana', total: 1000, factura: null, ...extra });

test('factura: tarjeta con las boletas del cliente y el IVA elegido', async () => {
  const db = crearDb({ boletas_venta: { b1: boleta(), b2: boleta({ total: 500 }) } });
  const r = await correr(db, 'proponer_factura', { boletaIds: ['b1', 'b2', 'b1'], ivaPct: 21 });
  assert.equal(r.respuestaHerramienta.ok, true);
  const a = r.acciones[0];
  assert.equal(a.kind, 'factura');
  assert.deepEqual(a.datos, { boletaIds: ['b1', 'b2'], clienteId: 'c1', clienteNombre: 'Kiosco Ana', ivaPct: 21 });
});

test('factura: rechaza boleta ya facturada, anulada, sin monto, de otro cliente, inexistente o IVA raro', async () => {
  const db = crearDb({
    boletas_venta: {
      ok: boleta(),
      fac: boleta({ factura: { id: 'f1', numero: 7 } }),
      anu: boleta({ anulada: { motivo: 'x' } }),
      cero: boleta({ total: 0 }),
      otro: boleta({ clienteId: 'c9', clienteNombre: 'Otro' }),
      suelta: boleta({ clienteId: null }),
    },
  });
  const malas = [['fac'], ['anu'], ['cero'], ['ok', 'otro'], ['nada'], ['suelta'], []];
  for (const boletaIds of malas) {
    const r = await correr(db, 'proponer_factura', { boletaIds, ivaPct: 0 });
    assert.ok(r.respuestaHerramienta.error, JSON.stringify(boletaIds));
    assert.equal(r.acciones.length, 0);
  }
  const iva = await correr(db, 'proponer_factura', { boletaIds: ['ok'], ivaPct: 7 });
  assert.match(iva.respuestaHerramienta.error, /IVA/);
});

test('el modelo ve las dos herramientas nuevas pero sigue sin proponer_cambio genérico', async () => {
  let cfg;
  const crearModelo = (c) => { cfg = c; return { startChat: () => ({ sendMessage: async () => ({ response: { functionCalls: () => [], text: () => 'ok' } }) }) }; };
  await ejecutarAgente({ db: {}, crearModelo, uid: 'u', mensajes: [{ rol: 'user', texto: 'hola' }], soloLectura: true });
  const nombres = cfg.functionDeclarations.map((d) => d.name);
  assert.ok(nombres.includes('proponer_mercaderia') && nombres.includes('proponer_factura'));
  assert.ok(!nombres.includes('proponer_cambio'));
});
