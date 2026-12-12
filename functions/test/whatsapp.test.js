import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { atenderEco, atenderMensaje, clienteDe, estadoVigente } from '../src/atencionWhatsApp.js';
import { responder } from '../src/cerebro.js';
import { normalizarNombre } from '../src/compartido/nombres.js';
import { desafioValido, enviarTexto, firmaValida, leerAviso } from '../src/whatsappMeta.js';

const AHORA = new Date('2026-11-17T12:00:00Z'); // martes 9:00 en Buenos Aires
const NUMERO = '5491155550000';
const cortes = ['Carré', 'Pechito'].map((nombre, i) => ({ id: `c${i}`, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] }));
const ana = { id: 'ana', nombre: 'Ana', contacto: { telefono: '11 5555-0000' }, roles: { cliente: true } };

/** Una base de mentira que recuerda lo guardado y lo enviado. */
const mundo = ({ contactos = [], datos = {}, ahora = AHORA } = {}) => {
  const m = { conversaciones: {}, guardados: [], enviados: [], vistos: new Set() };
  m.deps = {
    ahora,
    llm: null,
    yaProcesado: async (id) => m.vistos.has(id),
    excedeLimite: async () => false,
    leerConversacion: async (t) => m.conversaciones[t] || {},
    contactos: async () => contactos,
    datosCliente: async () => datos,
    catalogo: async () => ({ cortes, precios: [], promociones: [], faq: [], config: {} }),
    guardar: async (c) => {
      if (m.vistos.has(c.mensajeId)) return false;
      m.vistos.add(c.mensajeId);
      m.guardados.push(c);
      m.conversaciones[c.telefono] = c.parcial ? { ...m.conversaciones[c.telefono], ...c.conversacion } : c.conversacion;
      return true;
    },
    enviar: async (e) => { m.enviados.push(e); },
  };
  let n = 0;
  m.escribir = (texto, extra = {}) => {
    n += 1;
    return atenderMensaje({ id: `w${n}`, de: NUMERO, nombre: 'Perfil', numeroId: '123', texto, media: null, ...extra }, m.deps);
  };
  m.ultimo = () => m.guardados.at(-1);
  return m;
};

test('verificación del webhook y firma', () => {
  const query = { 'hub.mode': 'subscribe', 'hub.verify_token': 'abc', 'hub.challenge': '42' };
  assert.equal(desafioValido(query, 'abc'), '42');
  assert.equal(desafioValido(query, 'otro'), null);
  assert.equal(desafioValido(query, ''), null);
  const cuerpo = Buffer.from('{"a":1}');
  const firma = `sha256=${createHmac('sha256', 's3creto').update(cuerpo).digest('hex')}`;
  assert.equal(firmaValida(cuerpo, firma, 's3creto'), true);
  assert.equal(firmaValida(Buffer.from('{"a":2}'), firma, 's3creto'), false);
  assert.equal(firmaValida(cuerpo, firma, 'otro'), false);
  assert.equal(firmaValida(cuerpo, undefined, 's3creto'), false);
});

test('lee mensajes, audios, botones y ecos; ignora reacciones y estados', () => {
  const aviso = {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: '123', display_phone_number: '+54 9 11 7350-8899' },
      contacts: [{ wa_id: NUMERO, profile: { name: 'Ana' } }],
      messages: [
        { id: 'a', from: NUMERO, type: 'text', text: { body: '2 carre' } },
        { id: 'b', from: NUMERO, type: 'audio' },
        { id: 'c', from: NUMERO, type: 'interactive', interactive: { list_reply: { id: '4', title: 'Precios' } } },
        { id: 'd', from: NUMERO, type: 'reaction' },
      ],
      statuses: [{ id: 'x', status: 'read' }],
      message_echoes: [{ id: 'e', to: NUMERO }],
    } }] }],
  };
  const { mensajes, ecos } = leerAviso(aviso);
  assert.deepEqual(mensajes.map((m) => [m.id, m.texto, m.media, m.nombre]), [['a', '2 carre', null, 'Ana'], ['b', '', 'audio', 'Ana'], ['c', '4', null, 'Ana']]);
  assert.deepEqual(ecos, [{ id: 'e', para: NUMERO, numeroId: '123' }]);
  assert.deepEqual(leerAviso({ object: 'otro' }), { mensajes: [], ecos: [] });
  // Si el aviso es de otro número de la cuenta, el bot no se mete.
  aviso.entry[0].changes[0].value.metadata.display_phone_number = '5491100001111';
  assert.deepEqual(leerAviso(aviso), { mensajes: [], ecos: [] });
});

test('el envío va a Meta y un rechazo no muestra datos del cliente', async () => {
  let pedido;
  await enviarTexto({ token: 't', numeroId: '123', para: NUMERO, texto: 'hola', pedir: async (url, op) => { pedido = { url, op }; return { ok: true }; } });
  assert.match(pedido.url, /\/123\/messages$/);
  assert.equal(JSON.parse(pedido.op.body).to, NUMERO);
  await assert.rejects(
    enviarTexto({ token: 't', numeroId: '123', para: NUMERO, texto: 'hola', pedir: async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 131030 } }) }) }),
    (e) => /131030/.test(e.message) && !e.message.includes(NUMERO)
  );
});

test('reconoce al cliente por teléfono y no adivina si hay dos', () => {
  assert.equal(clienteDe(NUMERO, [ana]).id, 'ana');
  assert.equal(clienteDe(NUMERO, [ana, { ...ana, id: 'otra' }]), null);
  assert.equal(clienteDe('5491100000000', [ana]), null);
});

test('un cliente conocido hace un pedido y queda anotado', async () => {
  const m = mundo({ contactos: [ana] });
  await m.escribir('2 pechos y 2 carre');
  assert.equal(m.ultimo().conversacion.estado, 'completar');
  await m.escribir('1');
  await m.escribir('1'); // retira
  await m.escribir('1'); // confirma
  const { pedido } = m.ultimo();
  assert.equal(pedido.clienteId, 'ana');
  assert.equal(pedido.sumar, true);
  assert.deepEqual(pedido.renglones, ['2 Pechito', '2 Carré']);
  assert.equal(pedido.cliente, `Ana · +${NUMERO} (whatsapp, retira)`);
  assert.match(m.enviados.at(-1).texto, /quedó anotado/);
});

test('un número sin identificar queda marcado para revisar', async () => {
  const m = mundo();
  for (const t of ['2 carre', '1', '1', '1']) await m.escribir(t);
  const { pedido } = m.ultimo();
  assert.equal(pedido.clienteId, null);
  assert.equal(pedido.sumar, false);
  assert.equal(pedido.renglones[0], '⚠ Pedido de un número sin identificar');
});

test('con una persona atendiendo el bot calla y el mensaje queda en Respuestas', async () => {
  const m = mundo({ contactos: [ana] });
  await atenderEco({ id: 'eco', para: NUMERO }, m.deps);
  const antes = m.enviados.length;
  await m.escribir('hola');
  assert.equal(m.enviados.length, antes);
  assert.equal(m.ultimo().bandeja.texto, 'hola');
  assert.equal(m.ultimo().pedido, null);
  await m.escribir('menú');
  assert.equal(m.enviados.length, antes + 1);
  assert.equal(m.ultimo().conversacion.estado, 'menu');
  assert.equal(m.ultimo().bandeja, null);
});

test('la atención humana vence a las 12 horas', () => {
  const previa = { estado: 'humano', ultimaActividad: '2026-11-16T23:00:00Z' };
  assert.equal(estadoVigente(previa, AHORA).estado, 'menu');
  assert.equal(estadoVigente({ ...previa, ultimaActividad: '2026-11-17T05:00:00Z' }, AHORA).estado, 'humano');
});

test('un aviso repetido no se atiende dos veces', async () => {
  const m = mundo();
  const mensaje = { id: 'igual', de: NUMERO, nombre: '', numeroId: '123', texto: 'hola', media: null };
  assert.equal(await atenderMensaje(mensaje, m.deps), 'atendido');
  assert.equal(await atenderMensaje(mensaje, m.deps), 'repetido');
  assert.equal(m.guardados.length, 1);
});

test('BAJA marca al cliente', async () => {
  const m = mundo({ contactos: [ana] });
  await m.escribir('baja');
  assert.equal(m.ultimo().baja, 'ana');
});

test('el descanso tras responder desde el celular dura 15 minutos y el cliente no lo estira', () => {
  const hace = (min) => new Date(AHORA.getTime() - min * 60_000).toISOString();
  const previa = { estado: 'humano', ultimaPersona: hace(14), ultimaActividad: hace(0) };
  assert.equal(estadoVigente(previa, AHORA).estado, 'humano');
  assert.equal(estadoVigente({ ...previa, ultimaPersona: hace(16) }, AHORA).estado, 'menu');
});

test('con una persona atendiendo solo "menú" trae de vuelta al bot', async () => {
  const callado = await responder({ canal: 'whatsapp', estado: 'humano', texto: 'hola', ahora: AHORA }, {});
  const audio = await responder({ canal: 'whatsapp', estado: 'humano', media: 'audio', ahora: AHORA }, {});
  const vuelve = await responder({ canal: 'whatsapp', estado: 'humano', texto: 'Menú', ahora: AHORA }, {});
  assert.deepEqual([callado.respuestas, audio.respuestas], [[], []]);
  assert.equal(vuelve.estado, 'menu');
  assert.equal(vuelve.respuestas.length, 1);
});
