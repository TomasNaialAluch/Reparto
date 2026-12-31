import test from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarAgente } from '../agente.js';

// Base falsa mínima: solo lo que usan proponer_mercaderia y proponer_factura.
const crearDb = (tablas) => {
  const snap = (col, id) => ({ id, exists: !!tablas[col]?.[id], data: () => JSON.parse(JSON.stringify(tablas[col][id])) });
  return {
    tablas,
    collection: (col) => ({
      where: (campo, _op, valor) => ({ orderBy() { return this; }, limit: () => ({ get: async () => { const docs = Object.keys(tablas[col] || {}).filter((id) => tablas[col][id][campo] === valor).map((id) => snap(col, id)); return { docs, size: docs.length, empty: !docs.length }; } }) }),
      limit: () => ({ get: async () => { const docs = Object.keys(tablas[col] || {}).map((id) => snap(col, id)); return { docs, size: docs.length, empty: !docs.length }; } }),
      doc: (id) => ({ id, get: async () => snap(col, id) }),
    }),
  };
};

// Modelo falso: llama una herramienta y devuelve lo que ella contestó.
const correr = async (db, nombre, args, { pantalla, dice = 'ok' } = {}) => {
  let respuestaHerramienta;
  let turno = 0;
  const crearModelo = () => ({
    startChat: () => ({
      sendMessage: async (entrada) => {
        turno += 1;
        if (turno === 1) return { response: { functionCalls: () => [{ id: '1', name: nombre, args }], text: () => '' } };
        respuestaHerramienta = entrada[0].functionResponse.response.contenido;
        return { response: { functionCalls: () => [], text: () => dice } };
      },
    }),
  });
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u', mensajes: [{ rol: 'user', texto: 'hola' }], soloLectura: true, pantalla });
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
  assert.deepEqual(a.datos, { boletaIds: ['b1', 'b2'], clienteId: 'c1', clienteNombre: 'Kiosco Ana', ivaPct: 21, total: 1500 });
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
  await ejecutarAgente({ db: {}, crearModelo, permisos: ['gerente'], uid: 'u', mensajes: [{ rol: 'user', texto: 'hola' }], soloLectura: true });
  const nombres = cfg.functionDeclarations.map((d) => d.name);
  assert.ok(nombres.includes('proponer_mercaderia') && nombres.includes('proponer_factura'));
  assert.ok(!nombres.includes('proponer_cambio'));
});

test('pedido, reparto, deuda, contacto, gasto y cheque: preparan tarjeta, preguntan lo que falta y no escriben', async () => {
  const db = crearDb({
    contactos: { ...contactos, c2: { nombre: 'Kiosco Ana Maria', roles: { cliente: true }, activo: true } },
    pedidos: { q1: { fecha: '2026-12-30', cliente: 'Kiosco Ana', renglones: [] }, q2: { fecha: '2026-12-30', cliente: 'Super Sol', repartoId: 'r1' } },
    deudaPersonas: { d1: { nombre: 'Luis Pérez' } },
  });
  // pedido: "Kiosco Ana" es exacto aunque haya otro parecido
  const ped = await correr(db, 'proponer_pedido', { cliente: 'kiosco ana', fecha: '2026-12-30', renglones: ['10 kg lomo'] });
  assert.equal(ped.acciones[0].kind, 'pedido');
  assert.equal(ped.acciones[0].datos.clienteId, 'c1');
  assert.match((await correr(db, 'proponer_pedido', { cliente: 'kiosco', renglones: ['x'] })).respuestaHerramienta.error, /varios/);
  assert.match((await correr(db, 'proponer_pedido', { cliente: 'Kiosco Ana', renglones: [] })).respuestaHerramienta.error, /renglones/);
  // reparto: solo pedidos sin reparto
  const rep = await correr(db, 'proponer_reparto', { fecha: '2026-12-30', descripcion: 'Ciudad', clientes: ['Kiosco Ana'] });
  assert.deepEqual(rep.acciones[0].datos.pedidos, [{ id: 'q1', cliente: 'Kiosco Ana' }]);
  assert.match((await correr(db, 'proponer_reparto', { fecha: '2026-12-30', clientes: ['Super Sol'] })).respuestaHerramienta.error, /No hay pedidos sin reparto/);
  // deuda
  const d = await correr(db, 'proponer_movimiento_deuda', { persona: 'luis perez', tipo: 'resta', monto: 5000 });
  assert.equal(d.acciones[0].datos.personaId, 'd1');
  assert.match((await correr(db, 'proponer_movimiento_deuda', { persona: 'Luis', tipo: 'pago', monto: 5 })).respuestaHerramienta.error, /resta/);
  assert.match((await correr(db, 'proponer_movimiento_deuda', { persona: 'Luis', tipo: 'resta', monto: 0 })).respuestaHerramienta.error, /monto/);
  // contacto
  assert.match((await correr(db, 'proponer_contacto', { nombre: 'Kiosco Ana', cliente: true })).respuestaHerramienta.error, /ya existe/);
  assert.equal((await correr(db, 'proponer_contacto', { nombre: 'Nuevo SA', cliente: true })).acciones[0].datos.existenteId, null);
  assert.match((await correr(db, 'proponer_contacto', { nombre: 'Nuevo SA' })).respuestaHerramienta.error, /cliente, proveedor/);
  // gasto y cheque
  assert.equal((await correr(db, 'proponer_gasto', { descripcion: 'Nafta', monto: 20000, fecha: '2026-12-29' })).acciones[0].kind, 'gasto');
  assert.match((await correr(db, 'proponer_gasto', { descripcion: 'Nafta', monto: 20000, fecha: '29/12' })).respuestaHerramienta.error, /fecha/);
  assert.equal((await correr(db, 'proponer_cheque', { librador: 'Ana', importe: 1000 })).acciones[0].kind, 'cheque');
  assert.match((await correr(db, 'proponer_cheque', { importe: 1000 })).respuestaHerramienta.error, /librador/);
  assert.deepEqual(Object.keys(db.tablas).sort(), ['contactos', 'deudaPersonas', 'pedidos']);
});

test('facturar: lista boletas y filas de Mi Reparto sin boleta propia, y prepara la factura de una fila de reparto', async () => {
  const db = crearDb({
    contactos: { c1: { nombre: 'Kiosco Ana', roles: { cliente: true }, activo: true } },
    boletas_venta: {
      b1: { clienteId: 'c1', clienteNombre: 'Kiosco Ana', fecha: '2026-12-20', total: 1000, factura: null },
      b2: { clienteId: 'c1', clienteNombre: 'Kiosco Ana', fecha: '2026-12-21', total: 500, factura: { id: 'f' } },
    },
    repartos: { r1: { date: '2026-12-22', clientes: [{ id: 'k1', clientName: 'Kiosco Ana', billAmount: 7000 }, { id: 'k2', clientName: 'Otro', billAmount: 10 }] } },
  });
  const l = await correr(db, 'listar_ventas_sin_facturar', { cliente: 'ana' });
  assert.deepEqual(l.respuestaHerramienta.ventas.map((v) => [v.id, v.origen]), [['reparto_r1_k1', 'mi_reparto'], ['b1', 'boleta']]);
  const f = await correr(db, 'proponer_factura', { boletaIds: ['reparto_r1_k1'], ivaPct: 21 });
  assert.equal(f.acciones[0].kind, 'factura');
  assert.equal(f.acciones[0].datos.clienteId, 'c1');
  assert.equal(f.acciones[0].datos.total, 7000);
  const malo = await correr(db, 'proponer_factura', { boletaIds: ['reparto_r1_zz'], ivaPct: 21 });
  assert.match(malo.respuestaHerramienta.error, /No existe/);
  const ya = await correr(db, 'proponer_factura', { boletaIds: ['b2'], ivaPct: 21 });
  assert.match(ya.respuestaHerramienta.error, /ya está facturada/);
});

test('boleta nueva: usa el precio de la ficha, pide el que falta y muestra cómo quedaría', async () => {
  const db = crearDb({
    contactos: { c1: { nombre: 'Kiosco Ana', roles: { cliente: true }, activo: true, precios: { k1: { precioKg: 10000 } } } },
    cortes: { k1: { nombre: 'Nalga', activo: true, alias: ['nalga entera'] }, k2: { nombre: 'Peceto', activo: true } },
  });
  const ok = await correr(db, 'proponer_boleta_nueva', { cliente: 'ana', renglones: [{ producto: 'nalga entera', kg: 10 }], ivaPct: 21 });
  assert.equal(ok.acciones[0].kind, 'boleta_nueva');
  assert.equal(ok.respuestaHerramienta.subtotal, 100000);
  assert.equal(ok.respuestaHerramienta.total, 121000);
  assert.equal(ok.acciones[0].datos.facturar, true);
  const sinPrecio = await correr(db, 'proponer_boleta_nueva', { cliente: 'ana', renglones: [{ producto: 'nalga', kg: 10 }, { producto: 'peceto', kg: 5 }], ivaPct: 21 }, { pantalla: '/celu' });
  assert.equal(sinPrecio.acciones.length, 0);
  assert.deepEqual(sinPrecio.respuestaHerramienta.faltaPrecio, ['Peceto']);
  const conPrecio = await correr(db, 'proponer_boleta_nueva', { cliente: 'ana', renglones: [{ producto: 'nalga', kg: 10, precioKg: 11000 }, { producto: 'peceto', kg: 5, precioKg: 13000 }], facturar: false });
  assert.equal(conPrecio.respuestaHerramienta.total, 175000);
  assert.equal(conPrecio.acciones[0].datos.facturar, false);
  assert.match((await correr(db, 'proponer_boleta_nueva', { cliente: 'ana', renglones: [{ producto: 'nalga', kg: 10 }], facturar: true })).respuestaHerramienta.error, /IVA/);
  assert.match((await correr(db, 'proponer_boleta_nueva', { cliente: 'ana', renglones: [{ producto: 'zzz', kg: 10 }], facturar: false })).respuestaHerramienta.error, /No encuentro/);
});

const conBoletas = () => crearDb({
  contactos: { cf: { nombre: 'Consumidor final', roles: { cliente: true }, activo: true }, c1: { nombre: 'Kiosco Ana', roles: { cliente: true }, activo: true, precios: { k1: { precioKg: 8000 } } } },
  cortes: { k1: { nombre: 'Pecho', activo: true }, k2: { nombre: 'Peceto', activo: true } },
  boletas_venta: {
    b1: { clienteId: 'cf', fecha: '2026-12-29', renglones: [{ productoId: 'k1', producto: 'Pecho', kg: 5, precioKg: 8100 }] },
    b2: { clienteId: 'cf', fecha: '2026-12-31', anulada: true, renglones: [{ productoId: 'k1', producto: 'Pecho', kg: 5, precioKg: 1 }] },
    b3: { clienteId: 'cf', fecha: '2026-12-30', renglones: [{ producto: 'pecho', kg: 5, precioKg: 8500 }] },
    b4: { clienteId: 'c1', fecha: '2026-12-31', renglones: [{ productoId: 'k1', producto: 'Pecho', kg: 5, precioKg: 9900 }] },
  },
});
const pecho = (cliente, mas) => ({ cliente, renglones: [{ producto: 'pecho', kg: 60, ...mas }] });

test('boleta en una frase: sin precio en la ficha usa el último cobrado, sin factura ni IVA', async () => {
  const r = await correr(conBoletas(), 'proponer_boleta_nueva', pecho('consumidor final'));
  const { datos } = r.acciones[0];
  assert.equal(datos.facturar, false);
  assert.equal(datos.renglones[0].fuente, 'ultimo');
  assert.equal(datos.renglones[0].subtotal, 510000);
  assert.deepEqual(datos.renglones[0].conocido, { fuente: 'ultimo', precioKg: 8500, fecha: '2026-12-30' });
  const lista = await correr(conBoletas(), 'proponer_boleta_nueva', pecho('ana'));
  assert.equal(lista.acciones[0].datos.renglones[0].precioKg, 8000);
  const dicho = (await correr(conBoletas(), 'proponer_boleta_nueva', pecho('consumidor final', { precioKg: 9000 }))).acciones[0].datos.renglones[0];
  assert.equal(dicho.fuente, 'indicado');
  assert.equal(dicho.conocido.precioKg, 8500);
});

test('boleta sin ningún precio: en la compu va igual la tarjeta, con el precio vacío; en el celular se pregunta', async () => {
  const args = { cliente: 'ana', renglones: [{ producto: 'peceto', kg: 5 }] };
  const compu = await correr(conBoletas(), 'proponer_boleta_nueva', args);
  assert.equal(compu.acciones[0].datos.renglones[0].fuente, 'falta');
  assert.match(compu.respuestaHerramienta.mensaje, /Escribí el precio/);
  const celu = await correr(conBoletas(), 'proponer_boleta_nueva', args, { pantalla: '/celu' });
  assert.equal(celu.acciones.length, 0);
});

test('boleta: el texto no repite lo que ya muestra la tarjeta', async () => {
  const dice = (t) => correr(conBoletas(), 'proponer_boleta_nueva', pecho('ana'), { dice: t }).then((r) => r.texto);
  assert.equal(await dice('Armé la boleta.\n- **Cliente:** Ana\n- Pecho: 60 kg a $ 8.000\n- Total: $ 480.000'), 'Armé la boleta.');
  assert.equal(await dice('- Pecho: 60 kg\n[Tarjeta: Boleta; sin confirmar]'), 'Revisala y tocá Crear boleta.');
});
