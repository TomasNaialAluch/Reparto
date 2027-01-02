import test from 'node:test';
import assert from 'node:assert/strict';
import { atenderMensaje } from '../src/atencionWhatsApp.js';
import {
  comprobanteValido, esTitular, filasMenu, leerMonto, textoMenuDe, textoUltimosPedidos, ultimosPedidosDe,
} from '../src/clientes.js';
import { normalizarNombre } from '../src/compartido/nombres.js';
import { descargarMedia, enviarLista, leerAviso } from '../src/whatsappMeta.js';

const AHORA = new Date('2026-11-17T12:00:00Z');
const TITULAR = '5491155550000';
const EXTRA = '5491166660000';
const OTRO = '5491177770000';
const cortes = ['Carré', 'Pechito'].map((nombre, i) => ({ id: `c${i}`, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] }));
const ana = { id: 'ana', nombre: 'Ana', contacto: { telefono: '11 5555-0000', telefonosExtra: ['11 6666-0000'] }, roles: { cliente: true } };
const pedidosAna = [
  { clienteId: 'ana', fecha: '2026-11-10', creada: '2026-11-10T10:00:00Z', estado: 'entregado', renglones: [{ texto: '8 carré' }] },
  { clienteId: 'ana', fecha: '2026-11-12', creada: '2026-11-12T10:00:00Z', estado: 'entregado', renglones: [{ texto: '6 pechitos' }, { texto: '5 kg churrasquito' }] },
  { clienteId: 'ana', fecha: '2026-11-14', creada: '2026-11-14T10:00:00Z', estado: 'pendiente', renglones: [{ texto: '2 carré' }] },
  { clienteId: 'ana', fecha: '2026-11-01', creada: '2026-11-01T10:00:00Z', estado: 'entregado', renglones: [{ texto: '1 carré' }] },
  { clienteId: 'otro', fecha: '2026-11-16', creada: '2026-11-16T10:00:00Z', estado: 'pendiente', renglones: [{ texto: 'SECRETO de otro cliente' }] },
];

const mundo = ({ contactos = [ana], falloArchivo = false } = {}) => {
  const m = { conversaciones: {}, guardados: [], enviados: [], listas: [], vistos: new Set() };
  m.deps = {
    ahora: AHORA,
    llm: null,
    yaProcesado: async (id) => m.vistos.has(id),
    excedeLimite: async () => false,
    leerConversacion: async (t) => m.conversaciones[t] || {},
    contactos: async () => contactos,
    datosCliente: async (id) => ({ ultimosPedidos: ultimosPedidosDe(pedidosAna, id) }),
    catalogo: async () => ({ cortes, precios: [{ corte: 'Carré', precioKg: 9000, disponible: true }], promociones: [], faq: [], config: {} }),
    guardar: async (c) => {
      m.vistos.add(c.mensajeId);
      m.guardados.push(c);
      m.conversaciones[c.telefono] = c.conversacion;
      return true;
    },
    enviar: async (e) => { m.enviados.push(e); },
    enviarLista: async (e) => { m.listas.push(e); },
    guardarComprobante: async ({ archivo }) => {
      if (falloArchivo) throw new Error('sin storage');
      return { ruta: `comprobantes/ana/${archivo.id}.jpg`, mime: 'image/jpeg', bytes: 1234 };
    },
  };
  let n = 0;
  m.escribir = (texto, extra = {}, de = TITULAR) => {
    n += 1;
    return atenderMensaje({ id: `w${n}`, de, nombre: 'Perfil', numeroId: '123', texto, media: null, ...extra }, m.deps);
  };
  m.foto = (de = TITULAR, mime = 'image/jpeg') => m.escribir('', { media: 'imagen', archivo: { id: 'media1', mime } }, de);
  // El aviso va arriba del menú, en el mismo mensaje.
  m.texto = () => [...m.enviados.map((e) => e.texto), ...m.listas.map((l) => l.cuerpo)].join('\n---\n');
  return m;
};

test('monto: acepta formatos comunes y rechaza lo raro', () => {
  assert.equal(leerMonto('150000'), 150000);
  assert.equal(leerMonto('$150.000'), 150000);
  assert.equal(leerMonto('150.000,50'), 150000.5);
  assert.equal(leerMonto('150 mil'), 150000);
  assert.ok(Number.isNaN(leerMonto('0')));
  assert.ok(Number.isNaN(leerMonto('-5')));
  assert.ok(Number.isNaN(leerMonto('mucho')));
  assert.ok(Number.isNaN(leerMonto('999999999999')));
});

test('solo el teléfono principal es titular y solo se aceptan fotos o PDF', () => {
  assert.equal(esTitular(ana, TITULAR), true);
  assert.equal(esTitular(ana, EXTRA), false);
  assert.equal(esTitular(ana, ''), false);
  assert.equal(comprobanteValido({ id: 'x', mime: 'application/pdf' }), true);
  assert.equal(comprobanteValido({ id: 'x', mime: 'image/png' }), true);
  assert.equal(comprobanteValido({ id: 'x', mime: 'video/mp4' }), false);
  assert.equal(comprobanteValido({ id: 'x', mime: 'application/x-msdownload' }), false);
  assert.equal(comprobanteValido(null), false);
});

test('los últimos pedidos son solo del cliente, máximo 3, del más nuevo al más viejo', () => {
  const ultimos = ultimosPedidosDe(pedidosAna, 'ana');
  assert.deepEqual(ultimos.map((p) => p.fecha), ['2026-11-14', '2026-11-12', '2026-11-10']);
  assert.deepEqual(ultimosPedidosDe(pedidosAna, null), []);
  const texto = textoUltimosPedidos(ultimos);
  assert.match(texto, /Tus últimos 3 pedidos/);
  assert.match(texto, /14\/11 \(en preparación\)/);
  assert.match(texto, /5 kg churrasquito/);
  assert.doesNotMatch(texto, /SECRETO/);
  assert.match(textoUltimosPedidos([]), /No encontramos pedidos/);
});

test('el menú del titular trae "Informar un pago"; el del extra y el del desconocido, no', () => {
  const ids = (o) => filasMenu(o).map((f) => f.id);
  assert.deepEqual(ids({ identificado: true, titular: true }), ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.deepEqual(ids({ identificado: true, titular: false }), ['1', '2', '3', '4', '5', '6', '7']);
  assert.deepEqual(ids({}), ['1', '2', '3', '4', '5', '6', '7']);
  assert.match(textoMenuDe(filasMenu({ identificado: true, titular: true })), /8\. Informar un pago/);
  assert.ok(filasMenu({ identificado: true, titular: true }).every((f) => f.title.length <= 24));
});

test('lee fotos y archivos con su identificador', () => {
  const aviso = {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: '123', display_phone_number: '+54 9 11 7350-8899' },
      messages: [
        { id: 'a', from: TITULAR, type: 'image', image: { id: 'm1', mime_type: 'image/jpeg' } },
        { id: 'b', from: TITULAR, type: 'document', document: { id: 'm2', mime_type: 'application/pdf', filename: 'comp.pdf' } },
        { id: 'c', from: TITULAR, type: 'sticker' },
      ],
    } }] }],
  };
  const { mensajes } = leerAviso(aviso);
  assert.deepEqual(mensajes.map((m) => [m.media, m.archivo?.id, m.archivo?.mime]), [
    ['imagen', 'm1', 'image/jpeg'], ['imagen', 'm2', 'application/pdf'], ['imagen', undefined, undefined],
  ]);
});

test('la lista se arma con los límites de Meta y un rechazo no filtra datos', async () => {
  let enviado;
  await enviarLista({
    token: 't', numeroId: '1', para: TITULAR, cuerpo: 'Hola', filas: filasMenu({ identificado: true, titular: true }),
    pedir: async (url, init) => { enviado = JSON.parse(init.body); return { ok: true }; },
  });
  assert.equal(enviado.type, 'interactive');
  assert.equal(enviado.interactive.action.sections[0].rows.length, 8);
  await assert.rejects(
    enviarLista({ token: 't', numeroId: '1', para: TITULAR, cuerpo: 'x', filas: [], pedir: async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 100 } }) }) }),
    (e) => /400/.test(e.message) && !e.message.includes(TITULAR)
  );
});

test('descargar un comprobante: solo servidores de Meta y con tope de tamaño', async () => {
  const pedir = (url0, tam = 10, host = 'https://lookaside.fbsbx.com/x') => async (url) => (url.includes('graph.facebook.com')
    ? { ok: true, json: async () => ({ url: host, mime_type: 'image/jpeg', file_size: tam }) }
    : { ok: true, arrayBuffer: async () => new Uint8Array(10).buffer, headers: { get: () => 'image/jpeg' } });
  const bien = await descargarMedia({ token: 't', id: 'm1', pedir: pedir() });
  assert.equal(bien.datos.length, 10);
  assert.equal(bien.mime, 'image/jpeg');
  await assert.rejects(descargarMedia({ token: 't', id: 'm1', pedir: pedir('', 10, 'https://malo.example.com/x') }), /no es de Meta/);
  await assert.rejects(descargarMedia({ token: 't', id: 'm1', pedir: pedir('', 99_999_999) }), /grande/);
});

test('un cliente identificado recibe el menú como lista; con el 8 informa un pago', async () => {
  const m = mundo();
  await m.escribir('hola');
  assert.equal(m.listas.length, 1);
  assert.equal(m.listas[0].filas.at(-1).id, '8');
  assert.equal(m.enviados.length, 0);
});

test('pago completo: monto, comprobante y queda por confirmar (sin tocar saldos)', async () => {
  const m = mundo();
  await m.escribir('8');
  assert.match(m.texto(), /¿Cuánto transferiste\?/);
  await m.escribir('$150.000');
  assert.match(m.texto(), /Anotado: \$150\.000/);
  assert.equal(m.guardados.at(-1).pago, null);
  await m.foto();
  const guardado = m.guardados.at(-1);
  assert.equal(guardado.pago.monto, 150000);
  assert.equal(guardado.pago.clienteId, 'ana');
  assert.equal(guardado.pago.telefono, `+${TITULAR}`);
  assert.equal(guardado.pago.comprobante.ruta, 'comprobantes/ana/media1.jpg');
  assert.equal(guardado.pago.estado, undefined); // el estado "por confirmar" lo pone el guardado, nunca el bot
  assert.equal(guardado.pedido, null);
  assert.match(m.texto(), /Queda por confirmar/);
  assert.equal(m.conversaciones[TITULAR].estado, 'menu');
});

test('sin comprobante no hay pago: se insiste y después se cancela', async () => {
  const m = mundo();
  await m.escribir('8');
  await m.escribir('50000');
  await m.escribir('ya te pagué');
  await m.escribir('te lo mando después');
  await m.escribir('jaja');
  assert.ok(m.guardados.every((g) => !g.pago));
  assert.match(m.texto(), /No recibí el comprobante/);
  assert.equal(m.conversaciones[TITULAR].estado, 'menu');
});

test('un archivo que no es foto ni PDF no sirve', async () => {
  const m = mundo();
  await m.escribir('8');
  await m.escribir('50000');
  await m.foto(TITULAR, 'video/mp4');
  assert.match(m.texto(), /Ese archivo no me sirve/);
  assert.ok(m.guardados.every((g) => !g.pago));
  assert.equal(m.conversaciones[TITULAR].estado, 'pago_comprobante');
});

test('si no se puede guardar el comprobante, no se anota el pago y se avisa', async () => {
  const m = mundo({ falloArchivo: true });
  await m.escribir('8');
  await m.escribir('50000');
  await m.foto();
  assert.ok(m.guardados.every((g) => !g.pago));
  assert.match(m.texto(), /No pude guardar el comprobante/);
  assert.equal(m.conversaciones[TITULAR].estado, 'pago_comprobante');
  assert.equal(m.conversaciones[TITULAR].pendiente.monto, 50000);
});

test('"menú" cancela el pago y un monto que no se entiende no anota nada', async () => {
  const m = mundo();
  await m.escribir('8');
  await m.escribir('menú');
  assert.match(m.texto(), /no anoté ningún pago/);
  assert.equal(m.conversaciones[TITULAR].estado, 'menu');
  await m.escribir('8');
  await m.escribir('mucho');
  await m.escribir('bastante');
  await m.escribir('no sé');
  assert.match(m.texto(), /No pude entender el monto/);
  assert.ok(m.guardados.every((g) => !g.pago));
});

test('frases como "te transferí" también inician el pago', async () => {
  const m = mundo();
  await m.escribir('te transferí');
  assert.match(m.texto(), /¿Cuánto transferiste\?/);
});

test('un teléfono extra ve pedidos pero no puede informar pagos', async () => {
  const m = mundo();
  await m.escribir('hola', {}, EXTRA);
  assert.ok(m.listas[0].filas.every((f) => f.id !== '8'));
  await m.escribir('8', {}, EXTRA);
  assert.match(m.texto(), /teléfono principal/);
  assert.equal(m.conversaciones[EXTRA].estado, 'menu');
  await m.escribir('6', {}, EXTRA);
  assert.match(m.texto(), /Tus últimos 3 pedidos/);
  await m.escribir('te transferí', {}, EXTRA);
  assert.ok(m.guardados.every((g) => !g.pago));
});

test('un número desconocido no ve pedidos ni puede informar pagos', async () => {
  const m = mundo();
  await m.escribir('hola', {}, OTRO);
  assert.ok(m.listas[0].filas.every((f) => f.id !== '8'));
  await m.escribir('6', {}, OTRO);
  assert.match(m.texto(), /Todavía no tengo registrado tu número/);
  await m.escribir('8', {}, OTRO);
  assert.match(m.texto(), /Esa opción no existe/);
  await m.escribir('te transferí 5000', {}, OTRO);
  await m.foto(OTRO);
  assert.ok(m.guardados.every((g) => !g.pago));
  assert.doesNotMatch(m.texto(), /SECRETO|carré/i);
});

test('"Mis últimos pedidos" muestra solo los 3 del cliente', async () => {
  const m = mundo();
  await m.escribir('6');
  const t = m.texto();
  assert.match(t, /Tus últimos 3 pedidos/);
  assert.doesNotMatch(t, /SECRETO/);
  assert.doesNotMatch(t, /1 carré/); // el cuarto pedido no entra
});

test('a un cliente identificado los precios los confirma una persona', async () => {
  const m = mundo();
  await m.escribir('4');
  assert.match(m.texto(), /te los confirma una persona/);
  assert.doesNotMatch(m.texto(), /9\.000/);
  assert.equal(m.conversaciones[TITULAR].estado, 'humano');
});
