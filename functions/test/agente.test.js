import test from 'node:test';
import assert from 'node:assert/strict';
import { DECLARACIONES, ejecutarAgente, resolverAccion } from '../agente.js';

// ── Firestore falso en memoria (solo lo que usa el agente) ──
function crearDb(datos) {
  const tablas = JSON.parse(JSON.stringify(datos));
  let seq = 0;
  const docSnap = (col, id) => ({
    id,
    exists: !!tablas[col]?.[id],
    data: () => JSON.parse(JSON.stringify(tablas[col][id])),
  });
  const consulta = (col, filtros = [], orden = null, lim = Infinity) => ({
    where: (campo, op, valor) => consulta(col, [...filtros, { campo, op, valor }], orden, lim),
    orderBy: (campo, dir) => consulta(col, filtros, { campo, dir }, lim),
    limit: (n) => consulta(col, filtros, orden, n),
    get: async () => {
      let ids = Object.keys(tablas[col] || {});
      ids = ids.filter((id) =>
        filtros.every(({ campo, op, valor }) => {
          const v = tablas[col][id][campo];
          if (op === '==') return v === valor;
          if (op === '>=') return v >= valor;
          if (op === '<=') return v <= valor;
          if (op === 'in') return valor.includes(v);
          return false;
        })
      );
      if (orden) ids.sort((a, b) => (tablas[col][a][orden.campo] > tablas[col][b][orden.campo] ? 1 : -1) * (orden.dir === 'desc' ? -1 : 1));
      ids = ids.slice(0, lim);
      const docs = ids.map((id) => docSnap(col, id));
      return { docs, size: docs.length, empty: !docs.length };
    },
  });
  return {
    tablas,
    collection: (col) => ({
      ...consulta(col),
      doc: (id) => {
        const _id = id || `auto${++seq}`;
        return {
          id: _id,
          get: async () => docSnap(col, _id),
          set: async (d) => {
            (tablas[col] ||= {})[_id] = d;
          },
          update: async (d) => {
            Object.assign(tablas[col][_id], d);
          },
        };
      },
      add: async (d) => {
        const id = `auto${++seq}`;
        (tablas[col] ||= {})[id] = d;
        return { id };
      },
    }),
  };
}

// ── Modelo falso: devuelve una lista de turnos guionados ──
function modeloGuionado(turnos) {
  let i = 0;
  const recibidos = [];
  const crearModelo = () => ({
    startChat: () => ({
      sendMessage: async (entrada) => {
        recibidos.push(entrada);
        const t = turnos[i++];
        return {
          response: {
            functionCalls: () => t.llamadas || [],
            text: () => t.texto || '',
          },
        };
      },
    }),
  });
  return { crearModelo, recibidos };
}

const base = () =>
  crearDb({
    contactos: {
      c1: { nombre: 'Panadería Lucía', roles: { cliente: true }, saldo: 1500 },
      c2: { nombre: 'Carnicería Núñez', roles: { cliente: true }, saldo: 0 },
    },
    agenda: { a1: { texto: 'llamar a Sur', fecha: '2026-11-18', hecha: false } },
  });

const msg = (t) => [{ rol: 'user', texto: t }];

test('buscar_texto ignora acentos y mayúsculas y devuelve el resultado al modelo', async () => {
  const db = base();
  const { crearModelo, recibidos } = modeloGuionado([
    { llamadas: [{ name: 'buscar_texto', args: { coleccion: 'contactos', texto: 'NUNEZ' } }] },
    { texto: 'Encontré Carnicería Núñez.' },
  ]);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('buscá nunez') });
  assert.equal(r.texto, 'Encontré Carnicería Núñez.');
  const respuesta = recibidos[1][0].functionResponse.response.contenido;
  assert.equal(respuesta.cantidad, 1);
  assert.equal(respuesta.documentos[0].id, 'c2');
});

test('consultar filtra y convierte números', async () => {
  const db = base();
  const { crearModelo, recibidos } = modeloGuionado([
    { llamadas: [{ name: 'consultar', args: { coleccion: 'contactos', filtros: [{ campo: 'saldo', operador: '>=', valor: '1000', tipo: 'numero' }] } }] },
    { texto: 'ok' },
  ]);
  await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('quién debe') });
  const c = recibidos[1][0].functionResponse.response.contenido;
  assert.equal(c.cantidad, 1);
  assert.equal(c.documentos[0].nombre, 'Panadería Lucía');
});

test('colección no habilitada devuelve error y no consulta', async () => {
  const db = base();
  const { crearModelo, recibidos } = modeloGuionado([
    { llamadas: [{ name: 'consultar', args: { coleccion: 'asistente_acciones' } }] },
    { texto: 'no puedo' },
  ]);
  await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('x') });
  assert.match(recibidos[1][0].functionResponse.response.contenido.error, /no existe o no está habilitada/);
});

test('proponer_cambio NO aplica nada: deja una acción pendiente', async () => {
  const db = base();
  const { crearModelo } = modeloGuionado([
    {
      llamadas: [
        {
          name: 'proponer_cambio',
          args: { coleccion: 'agenda', operacion: 'actualizar', docId: 'a1', datos: { hecha: true }, resumen: 'Marcar como hecha' },
        },
      ],
    },
    { texto: 'Lo dejé listo para que confirmes.' },
  ]);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('marcá hecha') });
  assert.equal(db.tablas.agenda.a1.hecha, false, 'el dato no debe cambiar todavía');
  const accion = r.acciones.find((a) => a.tipo === 'cambio');
  assert.ok(accion);
  assert.deepEqual(accion.antes, { hecha: false });
  assert.equal(db.tablas.asistente_acciones[accion.id].estado, 'pendiente');
});

test('proponer_cambio rechaza colecciones no escribibles y campos reservados', async () => {
  const db = base();
  const { crearModelo, recibidos } = modeloGuionado([
    {
      llamadas: [
        { name: 'proponer_cambio', args: { coleccion: 'gestion_semanal', operacion: 'crear', datos: { x: 1 }, resumen: 'x' } },
        { name: 'proponer_cambio', args: { coleccion: 'agenda', operacion: 'crear', datos: { updatedAt: 1 }, resumen: 'x' } },
      ],
    },
    { texto: 'no' },
  ]);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('x') });
  assert.equal(r.acciones.length, 0);
  assert.match(recibidos[1][0].functionResponse.response.contenido.error, /No se pueden modificar/);
  assert.match(recibidos[1][1].functionResponse.response.contenido.error, /Campos no permitidos/);
});

test('abrir_pantalla valida la ruta', async () => {
  const db = base();
  const { crearModelo } = modeloGuionado([
    { llamadas: [{ name: 'abrir_pantalla', args: { ruta: '/hoy' } }, { name: 'abrir_pantalla', args: { ruta: '/secreta' } }] },
    { texto: 'Te abrí Hoy.' },
  ]);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('abrí hoy') });
  assert.deepEqual(
    r.acciones.map((a) => a.ruta),
    ['/hoy']
  );
});

test('confirmar aplica el cambio una sola vez y solo para su dueño', async () => {
  const db = base();
  const { crearModelo } = modeloGuionado([
    { llamadas: [{ name: 'proponer_cambio', args: { coleccion: 'agenda', operacion: 'crear', datos: { texto: 'pagar flete', fecha: '2026-11-19', hecha: false }, resumen: 'Anotar tarea' } }] },
    { texto: 'ok' },
  ]);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('anotá') });
  const id = r.acciones[0].id;

  const ajeno = await resolverAccion({ db, uid: 'otro', accionId: id, aceptar: true });
  assert.equal(ajeno.ok, false);

  const ok = await resolverAccion({ db, permisos: ['gerente'], uid: 'u1', accionId: id, aceptar: true });
  assert.equal(ok.ok, true);
  assert.equal(db.tablas.agenda[ok.docId].texto, 'pagar flete');
  assert.equal(db.tablas.agenda[ok.docId].creadoPor, 'asistente-ia');

  const repetido = await resolverAccion({ db, permisos: ['gerente'], uid: 'u1', accionId: id, aceptar: true });
  assert.equal(repetido.ok, false);
  assert.equal(Object.keys(db.tablas.agenda).length, 2, 'no se duplica');
});

test('cancelar no escribe en la colección', async () => {
  const db = base();
  const { crearModelo } = modeloGuionado([
    { llamadas: [{ name: 'proponer_cambio', args: { coleccion: 'agenda', operacion: 'actualizar', docId: 'a1', datos: { hecha: true }, resumen: 'x' } }] },
    { texto: 'ok' },
  ]);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('x') });
  const c = await resolverAccion({ db, permisos: ['gerente'], uid: 'u1', accionId: r.acciones[0].id, aceptar: false });
  assert.equal(c.estado, 'cancelada');
  assert.equal(db.tablas.agenda.a1.hecha, false);
});

test('corta si el modelo entra en bucle de herramientas', async () => {
  const db = base();
  const bucle = Array.from({ length: 20 }, () => ({ llamadas: [{ name: 'listar_colecciones', args: {} }] }));
  const { crearModelo } = modeloGuionado(bucle);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('x') });
  assert.match(r.texto, /Me enredé/);
});

test('exige que el último mensaje sea del usuario', async () => {
  const { crearModelo } = modeloGuionado([]);
  await assert.rejects(() => ejecutarAgente({ db: base(), crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: [{ rol: 'model', texto: 'hola' }] }));
});

test('proponer_cambio acepta datos_json (formato real de Gemini) y rechaza JSON inválido', async () => {
  const db = base();
  const { crearModelo, recibidos } = modeloGuionado([
    {
      llamadas: [
        { name: 'proponer_cambio', args: { coleccion: 'agenda', operacion: 'actualizar', docId: 'a1', datos_json: '{"hecha": true}', resumen: 'x' } },
        { name: 'proponer_cambio', args: { coleccion: 'agenda', operacion: 'crear', datos_json: '{no es json', resumen: 'x' } },
      ],
    },
    { texto: 'ok' },
  ]);
  const r = await ejecutarAgente({ db, crearModelo, permisos: ['gerente'], uid: 'u1', mensajes: msg('x') });
  assert.equal(r.acciones.length, 1);
  assert.deepEqual(r.acciones[0].datos, { hecha: true });
  assert.match(recibidos[1][1].functionResponse.response.contenido.error, /no es un JSON válido/);
});

test('ningún esquema de herramienta tiene OBJECT sin propiedades (Gemini lo rechaza)', () => {
  const revisar = (nodo, ruta) => {
    if (!nodo || typeof nodo !== 'object') return;
    if (nodo.type === 'OBJECT') assert.ok(nodo.properties && Object.keys(nodo.properties).length, `OBJECT vacío en ${ruta}`);
    Object.entries(nodo.properties || {}).forEach(([k, v]) => revisar(v, `${ruta}.${k}`));
    if (nodo.items) revisar(nodo.items, `${ruta}[]`);
  };
  DECLARACIONES.forEach((d) => revisar(d.parameters, d.name));
});
