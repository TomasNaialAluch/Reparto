import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEXTOS, ahoraAR, estaAbierto, etiquetaDia, fechaDeEnvio, fechaDelPedido, responder,
} from '../src/cerebro.js';
import { normalizarNombre } from '../src/compartido/nombres.js';

const mk = (id, nombre, alias = []) => ({ id, nombre, nombreNormalizado: normalizarNombre(nombre), alias });
const cortes = [mk('a', 'Asado'), mk('v', 'Vacío'), mk('b', 'Bondiola'), mk('l', 'Lomo'), mk('c', 'Costilla'), mk('cl', 'Costeleta')];

// Martes 17/11/2026 a las 09:00 en Buenos Aires (12:00 UTC)
const MARTES_9 = new Date('2026-11-17T12:00:00Z');
const MARTES_13 = new Date('2026-11-17T16:00:00Z');

const deps = (extra = {}) => ({
  cortes,
  precios: [{ corte: 'Asado', precioKg: 9800, disponible: true }, { corte: 'Vacío', precioKg: 12500, disponible: true }],
  actualizado: '2026-11-17',
  promociones: [{ titulo: 'Asado x 5 kg', descripcion: '10% off', desde: '2026-11-01', hasta: '2026-11-30', activa: true }],
  faq: [{ tema: 'Envíos', respuesta: 'Hacemos envíos en la zona.', activa: true }],
  config: {},
  ultimoPedido: null,
  llm: async () => ({ respondible: true, respuesta: 'Sí, hacemos envíos en la zona.' }),
  ...extra,
});

const hablar = (texto, entrada = {}, d = deps()) => responder({ canal: 'web', conCuenta: true, estado: 'menu', texto, ahora: MARTES_9, ...entrada }, d);

/** Manda el pedido y contesta "1" a "¿Está completo el pedido?". */
const completo = async (texto, d = deps()) => {
  const r = await hablar(texto, {}, d);
  assert.equal(r.estado, 'completar', texto);
  return hablar('1', { estado: r.estado, pendiente: r.pendiente }, d);
};

// ── Hora y fecha ──
test('ahoraAR convierte a hora de Buenos Aires', () => {
  assert.deepEqual(ahoraAR(MARTES_9), { fecha: '2026-11-17', minutos: 540, dow: 2 });
  assert.equal(ahoraAR(new Date('2026-11-17T02:30:00Z')).fecha, '2026-11-16'); // 23:30 del día anterior
});

test('estaAbierto: lunes a sábado de 4 a 12', () => {
  assert.equal(estaAbierto({ minutos: 239, dow: 2 }), false);
  assert.equal(estaAbierto({ minutos: 240, dow: 2 }), true);
  assert.equal(estaAbierto({ minutos: 719, dow: 6 }), true);
  assert.equal(estaAbierto({ minutos: 720, dow: 2 }), false);
  assert.equal(estaAbierto({ minutos: 600, dow: 0 }), false);
});

test('fechaDelPedido: hasta las 12 hoy, después el próximo día de reparto', () => {
  assert.equal(fechaDelPedido({ fecha: '2026-11-17', minutos: 540, dow: 2 }), '2026-11-17');
  assert.equal(fechaDelPedido({ fecha: '2026-11-17', minutos: 180, dow: 2 }), '2026-11-17'); // madrugada: es de hoy
  assert.equal(fechaDelPedido({ fecha: '2026-11-17', minutos: 750, dow: 2 }), '2026-11-18');
  assert.equal(fechaDelPedido({ fecha: '2026-11-21', minutos: 780, dow: 6 }), '2026-11-23'); // sábado tarde: salta el domingo
  assert.equal(fechaDelPedido({ fecha: '2026-11-22', minutos: 600, dow: 0 }), '2026-11-23'); // domingo
});

test('etiquetaDia', () => {
  assert.equal(etiquetaDia('2026-11-17', '2026-11-17'), 'hoy');
  assert.equal(etiquetaDia('2026-11-18', '2026-11-17'), 'mañana');
  assert.equal(etiquetaDia('2026-11-23', '2026-11-21'), 'el lunes');
});

// ── Menú y opciones ──
test('saludo muestra el menú', async () => {
  for (const t of ['hola', 'Buen día', 'menú', 'MENU', 'ayuda']) {
    const r = await hablar(t);
    assert.equal(r.estado, 'menu', t);
    assert.match(r.respuestas[0], /7. Hablar con una persona/, t);
  }
});

test('opción 3: horarios y dirección', async () => {
  const r = await hablar('3');
  assert.match(r.respuestas[0], /José E\. Rodó 6341/);
  assert.match(r.respuestas[0], /4 a 12 hs/);
});

test('opción 4: precios solo de lo disponible', async () => {
  const r = await hablar('4');
  assert.match(r.respuestas[0], /Asado: \$9\.800/);
  assert.match(r.respuestas[0], /Vacío: \$12\.500/);
});

test('opción 5: promociones vigentes', async () => {
  assert.match((await hablar('5')).respuestas[0], /Asado x 5 kg/);
  const sin = await hablar('5', {}, deps({ promociones: [] }));
  assert.match(sin.respuestas[0], /Por ahora no tenemos promociones/);
});

test('opción 6: sin identificar y con pedido', async () => {
  assert.equal((await hablar('6')).respuestas[0], TEXTOS.sinIdentificar);
  const r = await hablar('6', { identificado: true }, deps({ ultimoPedido: { estado: 'armado', fecha: '2026-11-17' } }));
  assert.match(r.respuestas[0], /ya está armado/);
});

test('opción 7: la IA intenta resolver antes de pasar a una persona', async () => {
  const filtro = await hablar('7');
  assert.equal(filtro.estado, 'filtro');
  assert.equal(filtro.respuestas[0], TEXTOS.contame);
  assert.equal((await hablar('persona', { estado: 'filtro' })).estado, 'humano');
});

test('opción 7 sin IA: pasa a humano', async () => {
  const r = await hablar('7', {}, deps({ llm: undefined }));
  assert.equal(r.estado, 'humano');
  assert.deepEqual(r.accion, { tipo: 'humano', motivo: 'pidio' });
});

test('opción inexistente vuelve al menú', async () => {
  const r = await hablar('9');
  assert.equal(r.estado, 'menu');
  assert.match(r.respuestas[0], /no existe/);
});

test('palabras clave: "a qué hora abren" y "precios"', async () => {
  assert.match((await hablar('a qué hora abren?')).respuestas[0], /4 a 12 hs/);
  assert.match((await hablar('pasame los precios')).respuestas[0], /Asado/);
});

// ── Pedido ──
test('opción 1 pide el pedido', async () => {
  const r = await hablar('1');
  assert.equal(r.estado, 'pedido');
  assert.equal(r.respuestas[0], TEXTOS.pedirPedido);
});

test('pedido claro pregunta si se retira o se envía', async () => {
  const r = await completo('10 kg asado, 5 kg vacío');
  assert.equal(r.estado, 'entrega');
  assert.deepEqual(r.pendiente.renglones, ['10 kg Asado', '5 kg Vacío']);
  assert.match(r.respuestas[0], /Anoté:\n10 kg Asado\n5 kg Vacío/);
  assert.match(r.respuestas[0], /¿Lo retirás o te lo enviamos\?/);
});

test('confirmar con 1 o "sí" crea el pedido', async () => {
  const pendiente = { renglones: ['10 Asado'], fecha: '2026-11-17' };
  for (const t of ['1', 'si', 'Sí', 'dale']) {
    const r = await hablar(t, { estado: 'confirmando', pendiente });
    assert.equal(r.accion.tipo, 'crearPedido', t);
    assert.deepEqual(r.accion.renglones, ['10 Asado']);
    assert.equal(r.estado, 'menu');
  }
});

test('corregir vuelve a pedir', async () => {
  const r = await hablar('2', { estado: 'confirmando', pendiente: { renglones: ['10 Asado'], fecha: '2026-11-17' } });
  assert.equal(r.estado, 'pedido');
});

// ── Retiro o envío (números sin días asignados) ──
const pendienteDe = (kg) => ({ renglones: [`${kg} Asado`], lineas: `${kg} kg Asado`, kg });
const elegir = (texto, kg, extra = {}) => hablar(texto, { estado: 'entrega', pendiente: pendienteDe(kg), ...extra });

test('retiro: sin mínimo, para hoy si está abierto', async () => {
  for (const texto of ['1', 'lo retiro', 'Paso a buscarlo']) {
    const r = await elegir(texto, 2);
    assert.equal(r.estado, 'confirmando', texto);
    assert.equal(r.pendiente.entrega, 'retiro');
    assert.equal(r.pendiente.fecha, '2026-11-17');
    assert.match(r.respuestas[0], /Retiro en el local para hoy/);
    assert.doesNotMatch(r.respuestas[0], /cerrados/);
  }
});

test('retiro fuera de horario avisa y va al día siguiente', async () => {
  const r = await elegir('1', 10, { ahora: MARTES_13 });
  assert.match(r.respuestas[0], /Retiro en el local para mañana/);
  assert.match(r.respuestas[0], /Ahora estamos cerrados/);
  assert.equal(r.pendiente.fecha, '2026-11-18');
});

test('envío sin días asignados con 50 kg o más: pide la dirección', async () => {
  const r = await elegir('2', 50);
  assert.equal(r.estado, 'direccion');
  assert.equal(r.respuestas[0], TEXTOS.pedirDireccion);
  assert.equal(r.accion, null);
});

test('la dirección pasa el envío a una persona y queda en el pedido', async () => {
  const r = await hablar('Av. Rivadavia 1234, Morón', { estado: 'direccion', pendiente: pendienteDe(50) });
  assert.equal(r.estado, 'humano');
  assert.match(r.respuestas[0], /Rivadavia 1234, Morón/);
  assert.equal(r.accion.motivo, 'envio');
  assert.equal(r.accion.direccion, 'Av. Rivadavia 1234, Morón');
  assert.equal(r.accion.texto, 'Dirección de entrega: Av. Rivadavia 1234, Morón');
});

test('dirección inválida se repregunta; "menú" vuelve', async () => {
  const mal = await hablar('ok', { estado: 'direccion', pendiente: pendienteDe(50) });
  assert.equal(mal.estado, 'direccion');
  assert.equal(mal.respuestas[0], TEXTOS.repetirDireccion);
  assert.equal((await hablar('hola', { estado: 'direccion', pendiente: pendienteDe(50) })).estado, 'menu');
});

test('envío sin días asignados con menos de 50 kg: pasa a venta minorista', async () => {
  const r = await elegir('2', 45);
  assert.equal(r.estado, 'menu');
  assert.equal(r.accion.tipo, 'minorista');
  assert.match(r.respuestas[0], /rosita-lista\.web\.app/);
});

test('en la elección: persona, menú, pedido nuevo y preguntas', async () => {
  assert.equal((await elegir('7', 10)).estado, 'resolver');
  assert.equal((await elegir('menú', 10)).estado, 'menu');
  assert.deepEqual((await elegir('40 kg lomo', 10)).pendiente.renglones, ['40 kg Lomo']);
  const pregunta = await elegir('cuánto sale el envío?', 40);
  assert.equal(pregunta.estado, 'entrega');
  assert.equal(pregunta.respuestas[0], TEXTOS.repetirEntrega);
});

// ── Clientes con días de envío asignados ──
const LUN_JUE = { clienteId: 'x', activo: true, dias: [1, 4], hora: '08:00' };
const conDias = (extra = {}) => deps({ programacion: { ...LUN_JUE, ...extra } });

test('fechaDeEnvio: usa los días del cliente, con corte a las 5', () => {
  assert.equal(fechaDeEnvio({ fecha: '2026-11-19', minutos: 299 }, LUN_JUE), '2026-11-19'); // jueves 4:59
  assert.equal(fechaDeEnvio({ fecha: '2026-11-19', minutos: 300 }, LUN_JUE), '2026-11-23'); // jueves 5:00 → lunes
  assert.equal(fechaDeEnvio({ fecha: '2026-11-17', minutos: 540 }, LUN_JUE), '2026-11-19');
  assert.equal(fechaDeEnvio({ fecha: '2026-11-17', minutos: 540 }, { ...LUN_JUE, saltear: ['2026-11-19'] }), '2026-11-23');
  assert.equal(fechaDeEnvio({ fecha: '2026-11-17', minutos: 540 }, { ...LUN_JUE, activo: false }), null);
  assert.equal(fechaDeEnvio({ fecha: '2026-11-17', minutos: 540 }, null), null);
});

test('con días asignados no pregunta: anota para su próximo día', async () => {
  const r = await completo('60 kg asado', conDias());
  assert.equal(r.estado, 'confirmando');
  assert.equal(r.pendiente.entrega, 'envio');
  assert.equal(r.pendiente.fecha, '2026-11-19');
  assert.match(r.respuestas[0], /Envío para el jueves/);
  assert.doesNotMatch(r.respuestas[0], /retirás/);
});

test('con días asignados y menos de 50 kg: pasa a venta minorista', async () => {
  const r = await completo('15 kg asado', conDias());
  assert.equal(r.estado, 'menu');
  assert.deepEqual(r.accion, { tipo: 'minorista' });
  assert.match(r.respuestas[0], /desde 50 kg, y tu pedido suma unos 15 kg/);
  assert.match(r.respuestas[0], /rosita-lista\.web\.app/);
});

test('con días asignados, 50 kg justos entra como mayorista', async () => {
  assert.equal((await completo('50 kg asado', conDias())).estado, 'confirmando');
});

test('programación apagada: pregunta retiro o envío', async () => {
  assert.equal((await completo('40 kg asado', conDias({ activo: false }))).estado, 'entrega');
});

test('con la programación pausada mucho tiempo, pasa a una persona', async () => {
  const r = await completo('60 kg asado', conDias({ pausadoHasta: '2027-03-01' }));
  assert.equal(r.estado, 'humano');
  assert.equal(r.accion.motivo, 'envio');
});

test('confirmar un envío guarda la forma de entrega', async () => {
  const pendiente = { ...pendienteDe(30), entrega: 'envio', fecha: '2026-11-19' };
  const r = await hablar('1', { estado: 'confirmando', pendiente }, conDias());
  assert.equal(r.accion.tipo, 'crearPedido');
  assert.equal(r.accion.entrega, 'envio');
  assert.equal(r.accion.fecha, '2026-11-19');
});

test('si confirma después del corte, se pregunta de nuevo con el día nuevo', async () => {
  const pendiente = { ...pendienteDe(30), entrega: 'envio', fecha: '2026-11-17' };
  const r = await hablar('si', { estado: 'confirmando', pendiente }, conDias());
  assert.equal(r.accion, null);
  assert.equal(r.pendiente.fecha, '2026-11-19');
  assert.match(r.respuestas[0], /Cambió el día/);
});

test('pedido con corte dudoso o sin kilos no se crea solo', async () => {
  for (const t of ['8 kg picaña', '5 kg lomo, vacío', '6 kg cost']) {
    const r = await hablar(t, {}, deps({ llm: undefined }));
    assert.equal(r.accion?.tipo, 'revisar', t);
    assert.equal(r.estado, 'menu');
    assert.equal(r.respuestas[0], TEXTOS.revisar);
  }
});

test('en estado pedido: "hoy no", texto sin kilos y volver al menú', async () => {
  assert.equal((await hablar('hoy no', { estado: 'pedido' })).respuestas[0], TEXTOS.sinPedido);
  assert.equal((await hablar('asado', { estado: 'pedido' }, deps({ llm: undefined }))).respuestas[0], TEXTOS.noEntendi);
  assert.equal((await hablar('menú', { estado: 'pedido' })).estado, 'menu');
});

test('"hoy no sé qué pedir" no se toma como "hoy no pido nada"', async () => {
  const r = await hablar('hoy no sé qué pedir', { estado: 'pedido' }, deps({ llm: undefined }));
  assert.equal(r.estado, 'pedido');
  assert.equal(r.respuestas[0], TEXTOS.noEntendi);
});

test('confirmando con basura repite la pregunta', async () => {
  const pendiente = { renglones: ['10 Asado'], fecha: '2026-11-17' };
  const r = await hablar('quizás', { estado: 'confirmando', pendiente });
  assert.equal(r.estado, 'confirmando');
  assert.deepEqual(r.pendiente, pendiente);
});

test('corregir mandando otro pedido directamente', async () => {
  const r = await hablar('8 kg lomo', { estado: 'confirmando', pendiente: { renglones: ['10 Asado'], fecha: '2026-11-17' } });
  assert.equal(r.estado, 'completar');
  assert.deepEqual(r.pendiente.renglones, ['8 kg Lomo']);
});

// ── Baja, audios, humano ──
test('BAJA', async () => {
  const r = await hablar('BAJA');
  assert.equal(r.accion.tipo, 'baja');
});

test('audio e imagen', async () => {
  assert.equal((await hablar('', { media: 'audio' })).respuestas[0], TEXTOS.audio);
  assert.equal((await hablar('', { media: 'imagen', estado: 'pedido' })).estado, 'pedido');
});

test('con una persona atendiendo, WhatsApp se calla y la prueba web puede volver', async () => {
  const wa = await hablar('hola', { canal: 'whatsapp', estado: 'humano' });
  assert.deepEqual(wa.respuestas, []);
  assert.equal(wa.estado, 'humano');
  const web = await hablar('menú', { canal: 'web', estado: 'humano' });
  assert.equal(web.estado, 'menu');
});

test('BAJA se respeta aunque haya una persona atendiendo', async () => {
  assert.equal((await hablar('baja', { canal: 'whatsapp', estado: 'humano' })).accion.tipo, 'baja');
});

// ── Texto libre con IA ──
test('pregunta cargada: contesta la IA', async () => {
  const r = await hablar('me mandan la mercadería al local?');
  assert.equal(r.accion.tipo, 'ia');
  assert.equal(r.respuestas[0], 'Sí, hacemos envíos en la zona.');
  assert.equal(r.respuestas[1], TEXTOS.menuAbajo);
});

test('si la IA no sabe, pasa a una persona', async () => {
  const r = await hablar('hacen asado para 200 personas?', {}, deps({ llm: async () => ({ respondible: false, respuesta: '' }) }));
  assert.equal(r.estado, 'humano');
  assert.equal(r.accion.motivo, 'sinRespuesta');
  assert.equal(r.respuestas[0], TEXTOS.sinDato);
});

test('si la IA falla o devuelve basura, pasa a una persona y no inventa', async () => {
  for (const llm of [async () => { throw new Error('caída'); }, async () => null, async () => ({ respondible: 'si' }), async () => ({ respondible: true, respuesta: '  ' })]) {
    const r = await hablar('tienen pollo?', {}, deps({ llm }));
    assert.equal(r.estado, 'humano');
    assert.equal(r.respuestas[0], TEXTOS.sinDato);
  }
});

test('sin preguntas frecuentes igual consulta la IA y, si no sabe, pasa a una persona', async () => {
  let llamadas = 0;
  const r = await hablar('tienen pollo?', {}, deps({ faq: [], llm: async () => { llamadas += 1; return null; } }));
  assert.equal(llamadas, 1);
  assert.equal(r.estado, 'humano');
});

test('las preguntas apagadas no se le pasan a la IA', async () => {
  let recibidas = null;
  await hablar('hola qué tal, hacen envíos?', {}, deps({
    faq: [{ tema: 'Envíos', respuesta: 'Sí.', activa: true }, { tema: 'Viejo', respuesta: 'No va', activa: false }],
    llm: async ({ faq }) => { recibidas = faq; return { respondible: true, respuesta: 'Sí.' }; },
  }));
  assert.deepEqual(recibidas.map((f) => f.tema), ['Envíos']);
});

test('un saludo con una pregunta es una pregunta, no solo un saludo', async () => {
  const r = await hablar('hola, hacen envíos?');
  assert.equal(r.accion?.tipo, 'ia');
  assert.equal((await hablar('hola, buen día, qué tal')).estado, 'menu');
});

test('"quiero saber..." no se confunde con hacer un pedido', async () => {
  const r = await hablar('quiero saber si hacen envíos');
  assert.equal(r.accion?.tipo, 'ia');
  assert.equal((await hablar('quiero hacer un pedido')).estado, 'pedido');
});

test('una pregunta larga con palabras del menú va a las preguntas frecuentes', async () => {
  const r = await hablar('me podrías decir a qué hora llega el reparto a mi barrio por favor');
  assert.equal(r.accion?.tipo, 'ia');
});

test('texto vacío muestra el menú', async () => {
  assert.equal((await hablar('   ')).estado, 'menu');
});

test('un mensaje larguísimo no rompe nada', async () => {
  const r = await hablar('a'.repeat(5000));
  assert.ok(Array.isArray(r.respuestas));
});

// ── Presupuesto ──
test('opción 2: pide los datos del presupuesto y lo pasa a una persona', async () => {
  const r = await hablar('2');
  assert.equal(r.estado, 'presupuesto');
  assert.equal(r.respuestas[0], TEXTOS.pedirPresupuesto);
  const texto = '300 kg de asado por semana, local en Morón';
  const fin = await hablar(texto, { estado: 'presupuesto' });
  assert.equal(fin.estado, 'humano');
  assert.deepEqual(fin.accion, { tipo: 'humano', motivo: 'presupuesto', renglones: [], texto });
});

test('presupuesto: un corte por renglón', async () => {
  const d = deps({ cortes: ['Paleta', 'Jamón', 'Pechito', 'Carré'].map((n) => mk(n, n)) });
  const r = await hablar('paleta 10kg, jamon 25 kg, 9 pechos, 7 carres', { estado: 'presupuesto' }, d);
  assert.deepEqual(r.accion.renglones, ['10 kg Paleta', '25 kg Jamón', '9 Pechito', '7 Carré']);
  assert.equal(r.accion.texto, '');
});

test('presupuesto: lo que no es un corte no se pierde', async () => {
  const texto = '20 kg bondiola, zona lanus';
  const r = await hablar(texto, { estado: 'presupuesto' });
  assert.deepEqual(r.accion.renglones, ['20 kg Bondiola']);
  assert.equal(r.accion.texto, `Mensaje: ${texto}`);
});

test('presupuesto: pedido con sus palabras, y salidas', async () => {
  assert.equal((await hablar('necesito un presupuesto')).estado, 'presupuesto');
  assert.equal((await hablar('cotizame 200 kg de asado')).accion.motivo, 'presupuesto');
  assert.equal((await hablar('menú', { estado: 'presupuesto' })).estado, 'menu');
  assert.equal((await hablar('persona', { estado: 'presupuesto' })).accion.motivo, 'pidio');
});

// ── Pedir una persona con un pedido a medias ──
const A_MEDIAS = {
  ...pendienteDe(40), entrega: 'envio', fecha: '2026-11-19',
  items: [{ texto: '40 kg asado', cantidad: 40, unidad: 'kg', corte: 'Asado', corteId: 'a' }],
};

test('7 o "persona" con un pedido a medias pregunta si está completo o lo descarta', async () => {
  for (const estado of ['completar', 'entrega', 'confirmando']) {
    for (const t of ['7', 'persona']) {
      const r = await hablar(t, { estado, pendiente: A_MEDIAS });
      assert.equal(r.estado, 'resolver', `${estado} ${t}`);
      assert.equal(r.accion, null);
      assert.deepEqual(r.pendiente.renglones, ['40 Asado']);
      assert.match(r.respuestas[0], /40 Asado[\s\S]*Descartarlo/);
    }
  }
});

test('completo o descartado: las dos pasan a una persona con el pedido', async () => {
  const pregunta = await hablar('7', { estado: 'confirmando', pendiente: A_MEDIAS });
  for (const [t, pedido] of [['1', 'completo'], ['está completo', 'completo'], ['2', 'descartado'], ['Descartarlo', 'descartado']]) {
    const r = await hablar(t, { estado: 'resolver', pendiente: pregunta.pendiente });
    assert.equal(r.estado, 'humano', t);
    assert.deepEqual(r.accion, { tipo: 'humano', motivo: 'pidio', renglones: ['40 Asado'], pedido }, t);
  }
});

test('sin contestar se repite la pregunta y al final pasa igual, sin perder el pedido', async () => {
  let r = await hablar('7', { estado: 'confirmando', pendiente: A_MEDIAS });
  for (const t of ['menú', 'no sé']) {
    r = await hablar(t, { estado: r.estado, pendiente: r.pendiente });
    assert.equal(r.estado, 'resolver', t);
  }
  r = await hablar('?', { estado: r.estado, pendiente: r.pendiente });
  assert.equal(r.estado, 'humano');
  assert.equal(r.accion.pedido, 'sinResolver');
});

test('pedir una persona mientras falta una aclaración también pregunta', async () => {
  const duda = await hablar('morcilla');
  assert.equal(duda.estado, 'aclarar');
  const r = await hablar('persona', { estado: duda.estado, pendiente: duda.pendiente });
  assert.equal(r.estado, 'resolver');
  assert.match(r.pendiente.renglones[0], /morcilla/i);
});

test('la dirección dice qué días se reparte a esa zona, si está cargada', async () => {
  const zonas = { dias: { 2: 'Morón, Ituzaingó', 4: 'Castelar, Morón' } };
  const r = await hablar('Belgrano 450, Morón', { estado: 'direccion', pendiente: pendienteDe(50) }, { zonas });
  assert.match(r.respuestas[0], /Esa zona la repartimos los martes y jueves/);
  const otra = await hablar('Belgrano 450, Tigre', { estado: 'direccion', pendiente: pendienteDe(50) }, { zonas });
  assert.doesNotMatch(otra.respuestas[0], /repartimos/);
});
