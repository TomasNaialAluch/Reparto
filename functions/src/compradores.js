// Quién es un comprador que conviene contactar y qué se le dice al que todavía no es cliente.
// Regla del negocio (2/1/2027): a quien no es cliente le contesta siempre el bot. No se pasan teléfonos ni se
// promete una persona: al que compra en cantidad se le piden los datos y se lo contacta. Lo que más se vende es
// cerdo y embutidos; carne vacuna y pollo, solo por cantidad. Son funciones puras: no tocan Firebase ni Gemini.
import { pesoDePieza } from './pesos.js';

/** Desde cuántos kilos se arma un presupuesto. Se cambia en Bot > Precios y respuestas > Página. */
export const MINIMO_PRESUPUESTO_KG = 50;
export const minimoDe = (config) => (Number(config?.minimoPresupuestoKg) > 0 ? Number(config.minimoPresupuestoKg) : MINIMO_PRESUPUESTO_KG);

export const PAGINA_CHAT = 'https://frigorificolatrinidad.com.ar/?chat=1';
export const PAGINA_CUENTA = 'https://frigorificolatrinidad.com.ar/cuenta';

const sinTildes = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const fmt = (n) => String(Math.round(n)).replace('.', ',');

const INVITACION = 'Si es una compra grande para tu negocio, escribí "presupuesto" y dejanos tus datos. Nos vamos a comunicar con vos.';

export const TEXTOS_NUEVOS = {
  audio: 'Por ahora no puedo escuchar audios ni ver imágenes. Escribime lo que necesitás y te contesto.',
  humano: `En este chat te contesto yo, el asistente. Contame qué necesitás y lo vemos ahora.\n\n${INVITACION}`,
  humanoConPedido: 'En este chat te contesto yo, el asistente. Sigamos con tu pedido: contestame la última pregunta o, si querés dejarlo, escribí "menú".',
  contame: 'Contame qué necesitás y te contesto ahora.',
  sinDato: `Eso no lo sé contestar. Te puedo ayudar con precios, horarios, pedidos y presupuestos.\n\n${INVITACION}`,
  enLaPagina: `También podés preguntar en el chat de nuestra página:\n${PAGINA_CHAT}`,
  invitacion: INVITACION,
  repetirEntrega: 'Respondé 1 para retirarlo en el local o 2 para envío.',
  sinIdentificar: `Todavía no tengo registrado tu número, así que no puedo ver tus pedidos.\n\nSi ya nos comprás, creá tu cuenta en nuestra página y ahí los ves:\n${PAGINA_CUENTA}`,
  revisar: 'Anoté tu mensaje para revisarlo. Nos vamos a comunicar con vos.',
  reclamo: 'Lamento el problema. Ya quedó anotado para revisarlo y nos vamos a comunicar con vos.',
  pedirPresupuesto: 'Dale, armamos tu presupuesto. Contame todo en un mensaje:\n- Tu nombre y el de tu negocio\n- Por qué zona queda\n- Qué cortes necesitás\n- Cuántos kilos, más o menos, y cada cuánto',
  pedirKilos: '¿Cuántos kilos necesitás, más o menos, y cada cuánto?',
  presupuestoAnotado: 'Listo, anotamos tu pedido de presupuesto. Nos vamos a comunicar con vos para pasártelo.',
  pedirDatos: 'Para ayudarte mejor, mandame en un mensaje tu nombre, el de tu negocio y por qué zona queda.',
  pedirNegocio: 'Para ayudarte mejor, contame cómo se llama tu negocio, por qué zona queda y cada cuánto comprás.',
  datosAnotados: 'Gracias, ya sumamos tus datos. Nos vamos a comunicar con vos.',
  sinMasDatos: 'No hay problema. Nos vamos a comunicar con vos igual.',
  pedidoCompleto: 'Listo, tu pedido quedó anotado. Nos vamos a comunicar con vos.',
  pedidoDescartado: 'Listo, descartamos el pedido.',
};

export const textoCompraChica = (minimo) => `Los presupuestos los armamos desde ${fmt(minimo)} kg. Para menos cantidad podés pedir acá mismo: escribime los cortes y cuánto querés, o "precios" para ver la lista.`;
export const textoVacunoYPollo = (minimo) => `La carne vacuna y el pollo los vendemos solo por cantidad, desde ${fmt(minimo)} kg. Lo que más trabajamos es cerdo y embutidos.`;

// ── Qué es vacuno o pollo ───────────────────────────────────────────────────────────────

const CERDO = /cerdo|porcin|lechon|chancho/;
const VACUNO_O_POLLO = new RegExp(`\\b(${[
  'vacun[oa]s?', 'vaca', 'novill[oa]s?', 'novillit[oa]s?', 'terner[oa]s?', '(media|medias) res(es)?', 'asados?', 'vacios?', 'lomos?', 'entranas?',
  'bifes?', 'cuadril', 'colitas?', 'nalgas?', 'pecetos?', 'bola de lomo', 'roast ?beef', 'cuadradas?', 'tortuguitas?', 'osobucos?', 'ossobucos?', 'faldas?',
  'matambres?', 'pollos?', 'pechugas?', 'supremas?', 'pata ?(y )?muslos?', 'alitas?', 'aves?',
].join('|')})\\b`);

/** La categoría cargada en Mercadería manda; si no dice nada, se decide por el nombre. */
export const esVacunoOPollo = (nombre, categoria = '') => {
  const [n, c] = [sinTildes(nombre), sinTildes(categoria)];
  if (CERDO.test(n) || CERDO.test(c)) return false;
  return VACUNO_O_POLLO.test(c) || VACUNO_O_POLLO.test(n);
};

// ── Cuántos kilos son ───────────────────────────────────────────────────────────────────

const PIEZA_SIN_DATO_KG = 5; // para estimar cortes de los que no sabemos el peso
const CAJA_KG = 20;
const MEDIA_RES_KG = 100;

/** Kilos aproximados de los renglones leídos. Es una estimación para separar compras chicas de grandes. */
export const kilosDeRenglones = (renglones) => renglones.reduce((total, r) => {
  const n = Number(r.cantidad) || 0;
  if (r.unidad === 'kg') return total + n;
  if (r.unidad === 'caja' || r.unidad === 'cajon') return total + n * CAJA_KG;
  return total + n * (pesoDePieza(r.corte || r.texto) ?? PIEZA_SIN_DATO_KG);
}, 0);

/** "1.500" → 1500; "12,5" → 12.5 */
const aNumero = (t) => Number(/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t.replace(',', '.'));
const LETRAS = { una: 1, un: 1, dos: 2, tres: 3, media: 0.5 };
const suma = (t, re, cada) => [...t.matchAll(re)].reduce((total, m) => total + (LETRAS[m[1]] ?? aNumero(m[1])) * cada, 0);

/** Kilos por entrega, o por semana si dice que compra varias veces. null si no dijo ninguna cantidad. */
export const kilosDelTexto = (texto, renglones = []) => {
  const t = sinTildes(texto);
  const escritos = suma(t, /(\d[\d.,]*)\s*(?:kgs?|kilos?|kilogramos?|k)\b/g, 1)
    + suma(t, /(\d[\d.,]*|una|dos|tres|media)\s*(?:toneladas?|tn)\b/g, 1000)
    + suma(t, /(\d+|una|dos|tres)?\s*medias? res(?:es)?\b/g, MEDIA_RES_KG);
  const sueltas = !escritos && /\bmedias? res(es)?\b/.test(t) ? MEDIA_RES_KG : 0;
  const kilos = Math.max(escritos || 0, sueltas, kilosDeRenglones(renglones.filter((r) => r.corte)));
  if (!kilos) return null;
  const veces = Number(t.match(/\b(\d) veces (?:por|a la) semana\b/)?.[1]) || (/\b(por dia|todos los dias|diario|diarios)\b/.test(t) ? 6 : 1);
  return Math.round(kilos * veces);
};

// ── Qué tipo de mensaje es ──────────────────────────────────────────────────────────────

/** Cuenta que compra para un negocio. */
export const compraParaNegocio = (texto) => /\b(por mayor|mayorista|reventa|revender|(?:tengo|tenemos|para|abro|abrimos|abrir) (?:un |una |mi |el |la |nuestro |nuestra )?(?:\w+ )?(?:carniceria|parrilla|restaurante?|resto|bodegon|rotiseria|supermercado|super|autoservicio|almacen|negocio|local|catering|comedor|hotel|salon|geriatrico|polleria|fiambreria|hamburgueseria))\b/.test(sinTildes(texto));

/** Un problema con algo que ya compró: no se puede perder. */
export const esReclamo = (texto) => /\b(reclamo|reclamar|quejas?|(?:vino|vinieron|llego|llegaron) (?:mal|podrid\w*|feo|fea|vencid\w*|en mal estado|cualquier cosa)|me (?:falto|faltaron)(?! (?:agregar|pedir|anotar|decir|sumar|poner))|no me (?:llego|llegaron|trajeron|mandaron)|me cobraron (?:de mas|mal))\b/.test(sinTildes(texto));

/** Pregunta condiciones o precio, no está dictando un pedido. */
export const consultaCompra = (texto) => /\b(precios?|cuanto|descuento|presupuesto|cotizar|cotizacion|cotizame|averiguar|consultar|consulta)\b/.test(sinTildes(texto));
