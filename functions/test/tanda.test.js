// Pedidos escritos en varios mensajes: charlas inventadas, sin datos de clientes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEXTO_CUENTA, TEXTO_PAGINA, TEXTO_TODO_JUNTO } from '../src/ayudaWhatsApp.js';
import { TEXTOS } from '../src/cerebro.js';
import { TEXTOS_NUEVOS } from '../src/compradores.js';
import { normalizarNombre } from '../src/compartido/nombres.js';
import { conProductos } from '../src/productos.js';
import { armarPartes, atenderTanda, PAUSA_MS, RESERVA_MS, TOPE_ESPERA_MS } from '../src/tandaWhatsApp.js';

const NUMERO = '5491155550000';
const cargados = ['Bondiola', 'Carre', 'Churrasquito', 'Jamon', 'Paleta', 'Panceta', 'Ribs'];
const cortes = conProductos(cargados.map((nombre, i) => ({ id: `c${i}`, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [] })));
const T0 = new Date('2026-11-17T12:00:00Z').getTime(); // martes 9:00 en Buenos Aires

/** Base, reloj y clientes de mentira. El tiempo avanza solo cuando el bot espera. */
const mundo = ({ config = {}, contactos = [], cuenta = false, llm = null } = {}) => {
  const m = { t: T0, conv: {}, tandas: {}, vistos: new Set(), guardados: [], enviados: [], agenda: [], n: 0, consultas: 0 };
  const deps = {
    llm: llm && (async (e) => { m.consultas += 1; return llm(e, m); }),
    yaProcesado: async (id) => m.vistos.has(id),
    excedeLimite: async () => false,
    leerConversacion: async (t) => m.conv[t] || {},
    contactos: async () => contactos,
    datosCliente: async () => ({}),
    catalogo: async () => ({ cortes, precios: [], promociones: [], faq: [], config }),
    tieneCuenta: async () => cuenta,
    guardar: async (c) => {
      const ids = c.mensajeIds || [c.mensajeId];
      if (ids.some((id) => m.vistos.has(id))) return false;
      ids.forEach((id) => m.vistos.add(id));
      m.guardados.push(c);
      m.conv[c.telefono] = c.conversacion;
      return true;
    },
    enviar: async (e) => { m.enviados.push({ ...e, t: m.t - T0 }); },
    anotarEnTanda: async ({ telefono, mensajes, duenio, reloj, reservaMs }) => {
      const ahora = reloj();
      const actual = m.tandas[telefono] || { mensajes: [] };
      const sin = mensajes.filter((x) => !m.vistos.has(x.id));
      const nuevos = sin.filter((x) => !actual.mensajes.some((a) => a.id === x.id));
      const todos = [...actual.mensajes, ...nuevos.map((x) => ({ ...x, llegada: ahora }))];
      if (!todos.length) return 'repetido';
      const libre = !(actual.venceEn > ahora);
      if (!libre && !nuevos.length) return sin.length ? 'enCurso' : 'repetido';
      m.tandas[telefono] = { mensajes: todos, ...(libre ? { duenio, venceEn: ahora + reservaMs } : { duenio: actual.duenio, venceEn: actual.venceEn }) };
      return libre ? 'duenio' : 'sumado';
    },
    verTanda: async ({ telefono, duenio }) => (m.tandas[telefono]?.duenio === duenio ? m.tandas[telefono].mensajes : null),
    renovarTanda: async ({ telefono, duenio, venceEn }) => {
      if (m.tandas[telefono]?.duenio !== duenio) return false;
      m.tandas[telefono].venceEn = venceEn;
      return true;
    },
    cerrarTanda: async ({ telefono, duenio, ids }) => {
      const t = m.tandas[telefono];
      if (t?.duenio !== duenio) return 0;
      t.mensajes = t.mensajes.filter((x) => !ids.includes(x.id));
      if (!t.mensajes.length) delete m.tandas[telefono];
      return t.mensajes.length;
    },
    soltarTanda: async (x) => { await deps.renovarTanda({ ...x, venceEn: 0 }); },
    reloj: () => m.t,
    esperar: async (ms) => { await m.avanzar(ms); },
  };
  m.deps = deps;
  m.resultados = [];
  /** Llega un mensaje: es un aviso de Meta aparte. */
  m.llega = async (texto, extra = {}) => {
    m.n += 1;
    const mensaje = { id: `w${m.n}`, de: NUMERO, nombre: 'Perfil', numeroId: '123', texto, media: null, hora: Math.floor(m.t / 1000), ...extra };
    const r = await atenderTanda(NUMERO, [mensaje], { ...deps, duenio: `d${m.n}` });
    m.resultados.push(r);
    return r;
  };
  m.avanzar = async (ms) => {
    const hasta = m.t + ms;
    for (;;) {
      m.agenda.sort((a, b) => a.en - b.en);
      if (!m.agenda.length || m.agenda[0].en > hasta) break;
      const a = m.agenda.shift();
      m.t = Math.max(m.t, a.en);
      await a.hacer();
    }
    m.t = Math.max(m.t, hasta);
  };
  /** Varios mensajes, cada uno `cada` ms después del anterior. */
  m.rafaga = async (textos, cada = 2000) => {
    textos.slice(1).forEach((x, i) => m.agenda.push({ en: m.t + cada * (i + 1), hacer: () => m.llega(x) }));
    await m.llega(textos[0]);
    await m.avanzar(120_000);
    return m.enviados.at(-1);
  };
  m.ultimo = () => m.guardados.at(-1);
  return m;
};

test('un pedido en cuatro mensajes se contesta una sola vez y completo', async () => {
  const m = mundo();
  await m.rafaga(['hola', 'buen dia', 'queria 2 carre', 'y 3 bondiolas']);
  assert.equal(m.enviados.length, 1);
  assert.match(m.enviados[0].texto, /Anoté:\n2 Carre\n3 Bondiola/);
  assert.equal(m.enviados[0].t, 6000 + PAUSA_MS);
  assert.deepEqual(m.resultados, ['sumado', 'sumado', 'sumado', 'atendido']);
  assert.equal(m.vistos.size, 4);
  assert.deepEqual(m.tandas, {});
});

test('la cantidad y el corte en mensajes distintos', async () => {
  for (const partes of [['quiero', '2', 'pechitos', '3', 'carre'], ['carre', '2', 'pechitos', '3'], ['mandame 2', 'karres', 'y 3 bomdiolas']]) {
    const m = mundo();
    await m.rafaga(partes);
    assert.equal(m.enviados.length, 1, partes.join('/'));
    assert.match(m.enviados[0].texto, /^Anoté:/, partes.join('/'));
    assert.equal(m.ultimo().conversacion.pendiente.renglones.length, 2, partes.join('/'));
  }
});

test('un mensaje que llega mientras se piensa la respuesta entra, y no se contesta lo viejo', async () => {
  const llm = async (_, m) => { await m.avanzar(3000); return null; };
  const m = mundo({ llm });
  m.agenda.push({ en: T0 + PAUSA_MS + 2000, hacer: () => m.llega('perdon, 2 carre') });
  await m.llega('necesito algo para el finde');
  assert.equal(m.enviados.length, 1);
  assert.equal(m.guardados.length, 1);
  assert.equal(m.guardados[0].mensajeIds.length, 2);
});

test('si no para de escribir se contesta igual al llegar al tope', async () => {
  const m = mundo();
  await m.rafaga(Array.from({ length: 20 }, (_, i) => `${i + 2} carre`), 4000);
  assert.ok(m.enviados[0].t <= TOPE_ESPERA_MS + 100, `${m.enviados[0].t}`);
  assert.equal(m.vistos.size, 20);
  assert.ok(m.enviados.length <= 4, `${m.enviados.length} respuestas`);
});

test('las opciones se contestan rápido, pero "2" y "pechitos" es una cantidad', async () => {
  const m = mundo();
  await m.rafaga(['2 carre']);
  const antes = m.t;
  await m.llega('1');
  assert.ok(m.t - antes <= 2000);
  assert.equal(m.ultimo().conversacion.estado, 'entrega');

  const otro = mundo();
  await otro.rafaga(['2 carre']);
  await otro.rafaga(['3', 'pechitos'], 1000);
  assert.deepEqual(otro.ultimo().conversacion.pendiente.renglones, ['2 Carre', '3 Pechito']);
});

test('"sí" y "lo retiro" juntos avanzan, pero nunca se confirma un pedido sin mostrarlo', async () => {
  const m = mundo();
  await m.rafaga(['2 carre']);
  const n = m.enviados.length;
  await m.rafaga(['si', 'lo retiro'], 1000);
  assert.equal(m.enviados.length, n + 1);
  assert.equal(m.ultimo().conversacion.estado, 'confirmando');
  assert.ok(m.guardados.every((g) => g.pedido === null));
});

test('repetir "1" por impaciencia no contesta dos preguntas', async () => {
  const m = mundo();
  await m.rafaga(['2 carre']);
  await m.rafaga(['1', '1'], 500);
  assert.equal(m.ultimo().conversacion.estado, 'entrega');
});

test('no se entiende: pide todo junto una vez, después lo deja anotado con todo y ofrece la página', async () => {
  const m = mundo({ config: { enlaceChat: true } });
  await m.rafaga(['q asy', 'mnd 3 d eso', 'lo d siempre 5', 'xfa']);
  assert.equal(m.enviados.length, 1);
  assert.equal(m.enviados[0].texto, TEXTO_TODO_JUNTO);
  // Ya queda a la vista del equipo, por si no contesta más.
  assert.match(m.ultimo().aMedias.texto, /mnd 3 d eso\nlo d siempre 5/);
  assert.equal(m.ultimo().pedido, null);

  await m.rafaga(['t dije 3 d eso', '5 d lo otro']);
  assert.equal(m.enviados.length, 2);
  assert.equal(m.enviados[1].texto, TEXTO_PAGINA);
  assert.equal(m.ultimo().aMedias.resuelto, true);
  assert.match(m.ultimo().pedido.renglones[0], /⚠ Revisar pedido/);
  assert.ok(['mnd 3 d eso', '5 d lo otro'].every((x) => m.ultimo().pedido.renglones.includes(x)));

  // No insiste con ninguno de los dos.
  await m.rafaga(['3 cosos', '5 cositos']);
  assert.ok(![TEXTO_TODO_JUNTO, TEXTO_PAGINA].includes(m.enviados.at(-1).texto));
});

test('con el enlace apagado, el segundo intento queda para revisar sin nombrar la página', async () => {
  const m = mundo({ config: { enlaceChat: false } });
  await m.rafaga(['mnd 3 d eso', '5 d lo otro']);
  await m.rafaga(['t dije 3 d eso', '5 d lo otro']);
  assert.equal(m.enviados.at(-1).texto, TEXTOS.revisar);
  assert.ok(m.ultimo().pedido);
});

test('si escribe todo junto se toma el pedido y se cierra lo que había quedado a medias', async () => {
  const m = mundo();
  await m.rafaga(['mnd 3 d eso', '5 d lo otro']);
  const { id } = m.ultimo().aMedias;
  await m.rafaga(['3 carre\n5 bondiolas']);
  assert.match(m.enviados.at(-1).texto, /Anoté:\n3 Carre\n5 Bondiola/);
  assert.equal(m.ultimo().aMedias.id, id);
  assert.equal(m.ultimo().aMedias.resuelto, true);
  assert.equal(m.ultimo().conversacion.ayuda, undefined);
});

test('una pregunta clara que el bot no sabe se contesta en un mensaje, sin pedirle que la escriba de nuevo', async () => {
  const m = mundo();
  await m.rafaga(['hola', 'una consulta', 'hacen factura a?']);
  assert.deepEqual(m.enviados.map((e) => e.texto), [`${TEXTOS_NUEVOS.sinDato}\n\n${TEXTOS_NUEVOS.enLaPagina}`]);
  assert.equal(m.ultimo().pedido, null);
  assert.equal(m.ultimo().conversacion.estado, 'menu');
});

test('si la base tarda en anotar, igual espera la pausa y contesta una sola vez', async () => {
  const m = mundo();
  const { anotarEnTanda } = m.deps;
  let primero = true;
  m.deps.anotarEnTanda = async (x) => {
    const r = await anotarEnTanda(x);
    if (primero) { primero = false; m.t += 8000; }
    return r;
  };
  m.agenda.push({ en: T0 + 9000, hacer: () => m.llega('3 bondiola') });
  await m.llega('2 carre');
  assert.equal(m.enviados.length, 1);
  assert.match(m.enviados[0].texto, /2 Carre\n3 Bondiola/);
});

test('baja y "menú" valen aunque vengan entre otros mensajes', async () => {
  const m = mundo();
  await m.rafaga(['hola', 'baja']);
  assert.equal(m.enviados.at(-1).texto, TEXTOS.baja);
  await m.rafaga(['2 carre', 'menu']);
  assert.equal(m.ultimo().conversacion.estado, 'menu');
});

test('si el aviso que atiende se cae, el reintento de Meta contesta por todos', async () => {
  const m = mundo();
  const { catalogo } = m.deps;
  m.deps.catalogo = async () => { throw new Error('se cayó la base'); };
  m.agenda.push({ en: T0 + 1000, hacer: () => m.llega('y 3 bondiolas') });
  await assert.rejects(m.llega('2 carre'));
  assert.equal(m.enviados.length, 0);
  m.deps.catalogo = catalogo;
  // Meta repite solo el primero: el segundo ya le había contestado que sí.
  const repetido = { id: 'w1', de: NUMERO, nombre: '', numeroId: '123', texto: '2 carre', media: null };
  assert.equal(await atenderTanda(NUMERO, [repetido], { ...m.deps, duenio: 'otro' }), 'atendido');
  assert.match(m.enviados[0].texto, /2 Carre\n3 Bondiola/);
  assert.equal(await atenderTanda(NUMERO, [repetido], { ...m.deps, duenio: 'otro2' }), 'repetido');
});

test('Meta repite un aviso que se está atendiendo: se le pide que pruebe después', async () => {
  const m = mundo();
  const mensaje = { id: 'x', de: NUMERO, nombre: '', numeroId: '123', texto: '2 carre', media: null };
  let segundo;
  m.agenda.push({ en: T0 + 1000, hacer: async () => { segundo = await atenderTanda(NUMERO, [mensaje], { ...m.deps, duenio: 'b' }); } });
  assert.equal(await atenderTanda(NUMERO, [mensaje], { ...m.deps, duenio: 'a' }), 'atendido');
  assert.equal(segundo, 'enCurso');
  assert.equal(m.enviados.length, 1);
});

test('si se colgó sin avisar, la reserva vence y el siguiente mensaje toma todo', async () => {
  const m = mundo();
  m.tandas[NUMERO] = { duenio: 'muerto', venceEn: T0 + RESERVA_MS, mensajes: [{ id: 'v', de: NUMERO, nombre: '', numeroId: '123', texto: '2 carre', media: null, llegada: T0 }] };
  m.t += RESERVA_MS + 1;
  await m.llega('3 bondiolas');
  assert.match(m.enviados[0].texto, /2 Carre\n3 Bondiola/);
});

test('un audio en el medio no tapa el pedido', async () => {
  const m = mundo();
  m.agenda.push({ en: T0 + 1000, hacer: () => m.llega('', { media: 'audio' }) });
  await m.llega('2 carre');
  assert.equal(m.enviados.length, 1);
  assert.match(m.enviados[0].texto, /2 Carre/);
  assert.ok(m.enviados[0].texto.endsWith(TEXTOS_NUEVOS.audio));
  assert.equal(m.ultimo().conversacion.estado, 'completar');
});

test('agrupar baja las consultas a la IA: una por tanda', async () => {
  const m = mundo({ llm: async () => ({ respondible: true, respuesta: 'Atendemos de 4 a 12.' }) });
  await m.rafaga(['che una duda', 'ustedes estan abiertos', 'los sabados a la tarde']);
  assert.equal(m.consultas, 1);
});

test('la cuenta de la página se recomienda al confirmar, sin repetir ni si ya tiene', async () => {
  const pedir = async (m) => { for (const x of ['2 carre', '1', '1', '1']) await m.rafaga([x]); return m.enviados.filter((e) => e.texto.includes(TEXTO_CUENTA)); };
  const m = mundo({ config: { recomendarCuenta: true } });
  assert.equal((await pedir(m)).length, 1);
  assert.match(m.enviados.at(-1).texto, /quedó anotado[\s\S]*Creá tu cuenta/);
  assert.equal((await pedir(m)).length, 1);
  assert.equal((await pedir(mundo({ config: { recomendarCuenta: true }, cuenta: true }))).length, 0);
  assert.equal((await pedir(mundo())).length, 0);
});

test('la charla de la captura: "Bueno" y "Gracias" no se contestan ni gastan IA', async () => {
  const m = mundo({ llm: async () => ({ respondible: true, respuesta: 'Si querés hacer un pedido, avisame.' }) });
  m.conv[NUMERO] = { estado: 'menu', historial: [{ de: 'bot', texto: TEXTOS.revisar, en: '' }] };
  for (const x of ['Bueno', 'Gracias', '👍', 'Ok, muchas gracias!', 'dale 👌🏽', 'listo gracias, hasta mañana']) await m.rafaga([x]);
  assert.equal(m.enviados.length, 0);
  assert.equal(m.consultas, 0);
  assert.equal(m.vistos.size, 6);
  // Lo que pide algo se sigue contestando, y con un solo mensaje.
  await m.rafaga(['se puede estacionar cerca']);
  assert.deepEqual(m.enviados.map((e) => e.texto), ['Si querés hacer un pedido, avisame.']);
});

test('"dale" contesta una pregunta del bot; "bueno" con un pedido no tapa el pedido', async () => {
  const m = mundo({ llm: async () => ({ respondible: true, respuesta: '¿Querés que te cuente los horarios?' }) });
  await m.rafaga(['tengo una duda']);
  await m.rafaga(['dale']);
  assert.equal(m.enviados.length, 2);
  await m.rafaga(['bueno', '2 carre']);
  assert.match(m.enviados.at(-1).texto, /^Anoté:\n2 Carre/);
  await m.rafaga(['dale']);
  assert.equal(m.ultimo().conversacion.estado, 'entrega');
});

test('un aviso y el menú salen en un solo mensaje', async () => {
  const m = mundo();
  const listas = [];
  m.deps.enviarLista = async (l) => { listas.push(l); };
  await m.rafaga(['9']);
  assert.equal(m.enviados.length + listas.length, 1);
  assert.match(listas[0].cuerpo, /^Esa opción no existe\.\n\nHola! Somos/);
});

test('los mensajes se ordenan por la hora en que los mandó, no por como llegaron', () => {
  const m = (id, texto, hora) => ({ id, texto, hora, llegada: 0, media: null });
  assert.equal(armarPartes([m('b', 'pechitos', 2), m('a', '2', 1)], 'menu', cortes)[0].texto, '2 pechitos');
});
