import test from 'node:test';
import assert from 'node:assert/strict';
import { atenderMensaje } from '../src/atencionWhatsApp.js';
import { responder } from '../src/cerebro.js';
import {
  configVigente, enviosQueTocan, errorDeMensaje, estadoRespuesta, fechaEnvio, proximaFecha, recibe, textoMensaje,
} from '../src/compartido/clientesFijos.js';
import { normalizarNombre } from '../src/compartido/nombres.js';
import { enviarPendientes } from '../src/envioFijos.js';
import { enviarPlantilla } from '../src/whatsappMeta.js';

const LUNES_MEDIODIA = new Date('2026-11-16T15:05:00Z'); // lunes 12:05 en Buenos Aires
const prendido = { activo: true };
const comisaria = { id: 'c1', nombre: 'Comisaría', contacto: { telefono: '11 5555-0000' }, roles: { cliente: true } };
const miembro = { id: 'c1', clienteId: 'c1', dias: [2, 5], activo: true };
const cortes = ['Carré'].map((nombre) => ({ id: 'k', nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] }));

const envios = ({ config = prendido, miembros = [miembro], ahora = LUNES_MEDIODIA, falla = false, ficha = comisaria } = {}) => {
  const m = { enviados: [], reservas: new Set(), resultados: [] };
  m.correr = () => enviarPendientes({
    ahora,
    config: async () => config,
    numeroId: async () => '123',
    miembros: async () => miembros,
    contactos: async () => [ficha],
    reservar: async (id) => (m.reservas.has(id) ? false : !!m.reservas.add(id)),
    enviar: async (e) => { if (falla) throw new Error('no'); m.enviados.push(e); },
    resultado: async (id, estado) => { m.resultados.push([id, estado]); },
  });
  return m;
};

test('el lunes al mediodía sale el del martes, una sola vez', async () => {
  const m = envios();
  assert.deepEqual(await m.correr(), { enviados: 1, fallidos: 0 });
  assert.deepEqual(await m.correr(), { enviados: 0, fallidos: 0 });
  assert.equal(m.enviados[0].para, '5491155550000');
  assert.deepEqual(m.enviados[0].variables, ['Comisaría']);
  assert.deepEqual(m.resultados, [['2026-11-17_c1', 'enviado']]);
});

test('apagado, fuera de hora, pausado o sin ese día no sale nada', async () => {
  for (const caso of [
    { config: {} },
    { ahora: new Date('2026-11-16T14:00:00Z') }, // 11:00
    { ahora: new Date('2026-11-16T19:00:00Z') }, // 16:00: ya no se manda tarde
    { miembros: [{ ...miembro, activo: false }] },
    { miembros: [{ ...miembro, dias: [5] }] },
  ]) {
    const m = envios(caso);
    await m.correr();
    assert.equal(m.enviados.length, 0);
  }
});

test('si Meta rechaza el envío queda como fallido y no se reintenta', async () => {
  const m = envios({ falla: true });
  assert.deepEqual(await m.correr(), { enviados: 0, fallidos: 1 });
  assert.deepEqual(await m.correr(), { enviados: 0, fallidos: 0 });
});

test('fechas del reparto y del envío', () => {
  const [martes, viernes] = configVigente(prendido).repartos;
  assert.equal(proximaFecha(2, { fecha: '2026-11-17', minutos: 4 * 60 }), '2026-11-17');
  assert.equal(proximaFecha(2, { fecha: '2026-11-17', minutos: 6 * 60 }), '2026-11-24');
  assert.equal(fechaEnvio('2026-11-17', martes), '2026-11-16');
  assert.equal(fechaEnvio('2026-11-20', viernes), '2026-11-19');
  assert.equal(enviosQueTocan(configVigente(prendido), { fecha: '2026-11-19', minutos: 12 * 60 })[0].fechaReparto, '2026-11-20');
  assert.match(textoMensaje('Ana', 5), /^Hola Ana, ¿qué te preparo para mañana\?/);
});

test('estado en el tablero', () => {
  assert.equal(estadoRespuesta(undefined, { estado: 'enviado' }), 'sin');
  assert.equal(estadoRespuesta(undefined, { estado: 'fallido' }), 'fallido');
  assert.equal(estadoRespuesta({ textos: [{}] }), 'revisar');
  assert.equal(estadoRespuesta({ textos: [{}], completo: true }), 'completo');
  assert.equal(estadoRespuesta({ textos: [{}], completo: true, pedido: true }), 'pedido');
});

test('"estoy completo" no anota nada y en un pedido a medias lo da por cerrado', async () => {
  const nada = await responder({ canal: 'whatsapp', texto: 'Hola, estoy completo, gracias' }, { cortes });
  assert.equal(nada.accion.tipo, 'sinPedido');
  const medio = await responder(
    { canal: 'whatsapp', estado: 'completar', texto: 'estoy completo', pendiente: { renglones: ['60 Carré'], items: [{ texto: '60 carre', cantidad: 60, unidad: 'u', corte: 'Carré', corteId: 'k' }] } },
    { cortes, programacion: miembro }
  );
  assert.notEqual(medio.accion?.tipo, 'sinPedido');
  assert.equal(medio.estado, 'confirmando');
});

test('la respuesta de un cliente fijo va a su próximo reparto y lo saluda por el nombre', async () => {
  const guardados = [];
  const enviados = [];
  const deps = {
    ahora: LUNES_MEDIODIA,
    llm: null,
    yaProcesado: async () => false,
    excedeLimite: async () => false,
    leerConversacion: async () => ({}),
    contactos: async () => [comisaria],
    datosCliente: async () => ({ programacion: miembro }),
    catalogo: async () => ({ cortes, precios: [], promociones: [], faq: [], config: {} }),
    guardar: async (c) => { guardados.push(c); return true; },
    enviar: async (e) => { enviados.push(e); },
  };
  const escribir = (texto) => atenderMensaje({ id: texto, de: '5491155550000', numeroId: '123', texto, media: null }, deps);
  await escribir('estoy completo');
  assert.deepEqual(
    [guardados[0].respuestaFijos.fechaReparto, guardados[0].respuestaFijos.tipo, guardados[0].pedido],
    ['2026-11-17', 'completo', null]
  );
  await escribir('hola');
  assert.match(enviados.at(-1).texto, /^Hola Comisaría! Somos/);
});

test('la plantilla se manda con sus dos variables', async () => {
  let cuerpo;
  await enviarPlantilla({
    token: 't', numeroId: '1', para: '549', nombre: 'reparto_fijo', idioma: 'es_AR', variables: ['Ana', 'martes'],
    pedir: async (_, opciones) => { cuerpo = JSON.parse(opciones.body); return { ok: true }; },
  });
  assert.equal(cuerpo.type, 'template');
  assert.deepEqual(cuerpo.template.components[0].parameters.map((p) => p.text), ['Ana', 'martes']);
});

test('el mensaje editado se valida y lo que sale es la plantilla aprobada', async () => {
  assert.equal(errorDeMensaje('Hola {nombre}, el {dia} paso.'), '');
  for (const mal of ['', '{nombre}, hola.', 'Hola {nombre}', 'Hola {precio} che.', 'Hola {nombre} y {nombre} che.']) {
    assert.notEqual(errorDeMensaje(mal), '', mal);
  }
  const m = envios({ config: { activo: true, mensaje: 'borrador', plantilla: 'reparto_fijo_2', mensajeAprobado: 'El {dia} paso, {nombre}. Chau.' } });
  await m.correr();
  assert.equal(m.enviados[0].nombre, 'reparto_fijo_2');
  assert.deepEqual(m.enviados[0].variables, ['martes', 'Comisaría']);
});

test('el saludo usa el nombre elegido para el saludo', async () => {
  const m = envios({ miembros: [{ ...miembro, saludo: 'Jorge' }] });
  await m.correr();
  assert.deepEqual(m.enviados[0].variables, ['Jorge']);
});

test('un cliente al que todavía no se le escribió se distingue del que no contestó', () => {
  assert.equal(estadoRespuesta(undefined, undefined), 'sinEnvio');
  assert.equal(estadoRespuesta(undefined, { estado: 'enviado' }), 'sin');
});

test('el dato `fijo` de la ficha decide quién recibe: en pausa, de baja o sin ese día, no', () => {
  const fijo = { dias: [2], activo: true };
  assert.equal(recibe(fijo, '2026-12-22'), true); // martes
  assert.equal(recibe(fijo, '2026-12-23'), false); // miércoles
  assert.equal(recibe({ ...fijo, activo: false, baja: true }, '2026-12-22'), false);
  assert.equal(recibe({ ...fijo, saltear: ['2026-12-22'] }, '2026-12-22'), false);
});

test('el bot reconoce al cliente por cualquiera de sus teléfonos, y no adivina si el número está en dos fichas', async () => {
  const { clienteDe } = await import('../src/atencionWhatsApp.js');
  const a = { id: 'a', nombre: 'A', contacto: { telefono: '11 4567-8901', telefonosExtra: ['11 2222-3333'] } };
  const b = { id: 'b', nombre: 'B', contacto: { telefono: '11 5555-6666' } };
  assert.equal(clienteDe('+5491122223333', [a, b])?.id, 'a');
  assert.equal(clienteDe('+5491145678901', [a, b])?.id, 'a');
  assert.equal(clienteDe('+5491155556666', [a, b])?.id, 'b');
  assert.equal(clienteDe('+5491122223333', [a, { ...b, contacto: { telefono: '11 2222-3333' } }]), null);
});

test('cada teléfono puede llevar un nombre de identificación y se encuentra por él', async () => {
  const { coincideTelefono, telefonosConNombre, textoTelefono } = await import('../src/compartido/whatsapp.js');
  const ficha = { contacto: { telefono: '11 4567-8901', telefonosExtra: ['11 2222-3333'], nombresTelefonos: { 112222333: 'x', 1122223333: 'Oficina Jorge' } } };
  const lista = telefonosConNombre(ficha);
  assert.deepEqual(lista.map(textoTelefono), ['11 4567-8901', '11 2222-3333 (Oficina Jorge)']);
  assert.equal(coincideTelefono(ficha, 'oficina'), true);
  assert.equal(coincideTelefono(ficha, 'jórge'), true);
  assert.equal(coincideTelefono(ficha, '2222'), true);
  assert.equal(coincideTelefono(ficha, 'esposa'), false);
});

test('con "todos sus números" sale un mensaje por número, una sola vez cada uno; sin marcar, solo el principal', async () => {
  const ficha = { ...comisaria, contacto: { telefono: '11 5555-0000', telefonosExtra: ['11 4444-1111', '11 5555-0000'], nombresTelefonos: { 1144441111: 'Jorge' } } };
  const solo = envios({ ficha });
  await solo.correr();
  assert.deepEqual(solo.enviados.map((e) => e.para), ['5491155550000']);

  const todos = envios({ ficha, miembros: [{ ...miembro, todosLosNumeros: true }] });
  assert.deepEqual(await todos.correr(), { enviados: 2, fallidos: 0 });
  assert.deepEqual(await todos.correr(), { enviados: 0, fallidos: 0 });
  assert.deepEqual(todos.enviados.map((e) => e.para), ['5491155550000', '5491144441111']);
  assert.deepEqual(todos.enviados.map((e) => e.variables[0]), ['Comisaría', 'Jorge']);
  assert.deepEqual(todos.resultados.map((r) => r[0]), ['2026-11-17_c1', '2026-11-17_c1_5491144441111']);
});

test('un pedido que entra por el segundo número queda en la misma ficha y anota de qué número vino', async () => {
  const ficha = { ...comisaria, contacto: { telefono: '11 5555-0000', telefonosExtra: ['11 4444-1111'], nombresTelefonos: { 1144441111: 'Jorge' } } };
  const guardados = [];
  const deps = {
    ahora: LUNES_MEDIODIA, llm: null,
    yaProcesado: async () => false, excedeLimite: async () => false, leerConversacion: async () => ({}),
    contactos: async () => [ficha], datosCliente: async () => ({ programacion: miembro }),
    catalogo: async () => ({ cortes, precios: [], promociones: [], faq: [], config: {} }),
    guardar: async (c) => { guardados.push(c); return true; }, enviar: async () => {},
  };
  await atenderMensaje({ id: 'p1', de: '5491144441111', numeroId: '123', texto: '60 carré', media: null }, deps);
  await atenderMensaje({ id: 'p2', de: '5491144441111', numeroId: '123', texto: 'sí', media: null }, deps);
  await atenderMensaje({ id: 'p3', de: '5491144441111', numeroId: '123', texto: 'sí', media: null }, deps);
  const pedido = guardados.map((g) => g.pedido).find(Boolean);
  assert.ok(pedido, 'debería haber un pedido');
  assert.equal(pedido.clienteId, 'c1');
  assert.equal(pedido.telefono, '5491144441111');
  assert.match(pedido.notas, /Jorge/);
});
