// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Convierte lo que escribe un cliente por WhatsApp en renglones de pedido.
// Es local y determinista (sin IA), igual que la carga rápida de pesadas: usa el catálogo de
// cortes de `cortes.js`. Ante la duda NO adivina: marca el renglón para revisar.
// Las formas de escribir salen de cómo piden los clientes mayoristas.
import { normalizarNombre } from './nombres.js';
import { MATCH_SEGURO, reconocerCorte } from './cortes.js';
import { parseKg } from './pesadas.js';

/** Se separa por salto de línea, ";", "," (menos la coma decimal: "3,5"), "." de cierre y " y ". */
const SEPARADORES = /\n|;|,(?!\d)|[.!?]+(?!\d)|\s+y\s+/i;

const NUMERO = '\\d+(?:[.,]\\d+)?';

/** Cómo escriben cada unidad ("5k", "3 lg" y "3 kd" son kilos mal tipeados). */
const UNIDADES = {
  kg: 'kgs?|kilos?|kilogramos?|k|kd|lg',
  u: 'unidades|unidad|unid|uni|u',
  caja: 'cajas?',
  cajon: 'cajon(?:es)?',
  gancho: 'ganchos?',
};
const TODAS = Object.values(UNIDADES).join('|');
const unidadDe = (palabra) => (palabra
  ? Object.keys(UNIDADES).find((k) => new RegExp(`^(?:${UNIDADES[k]})$`).test(palabra)) ?? null
  : null);

/** Cortes que, si no se aclara nada, se piden por kilo o por unidad. Los demás no se adivinan. */
const POR_KILO = /\b(churrasquito|manito|patita|pata|cuerito|cuero|recorte|papada|chinchulin)/;
const POR_UNIDAD = /\b(carre|pechito|bondiola|rib|paleta|cochinillo|chivito)/;

/** Otras formas de escribir un mismo corte. */
const VARIANTES = [
  [/^[ck]arres?$/, 'carre'],
  [/^(churrasco|churraskito|churrasquito)s?$/, 'churrasquito'],
  [/^(pecho|pechito|penchito)s?$/, 'pechito'],
  [/^(bondiola|bomdiola|bondoila)s?$/, 'bondiola'],
  [/^ribs?$/, 'ribs'],
];

/** Aclaraciones del cliente: no son parte del nombre del corte, pero hay que conservarlas. */
const DETALLES = new RegExp(`\\(?\\b(?:${[
  'bien chic[oa]s?', 'chic[oa]s? chic[oa]s?', 'chic[oa]s?', 'grandes?', 'lind[oa]s?', 'especial(?:es)?', 'cort[oa]s?',
  'fresc[oa]s?', 'congelad[oa]s?', '(?:sin|poca) grasa', 'desgrasad[oa]s?', 'sin (?:la )?punta',
  'cortad[oa]s?(?: en bifes)?', 'en bifes', 'lo mejor posible',
].join('|')})\\b\\)?`, 'g');

/** Saludos y cortesías que acompañan el pedido y no son un renglón. */
const RUIDO = [
  /^(hola|buen dia|buenos dias|buenas(?: tardes| noches)?)(?: (?:jorge|jorgito|tano|amigo))?\b/,
  /\b(muchas )?gracias\b/,
  /\bpor favor\b|\bporfa\b/,
  /\b(para )?manana( me traes)?\b:?/,
  /^(jorge|jorgito|tano|amigo)$/,
];

const normalizar = (texto) => normalizarNombre(texto).replace(/[¡!¿?.]+/g, ' ').replace(/\s+/g, ' ').trim();

/** "BAJA", "no quiero más mensajes", "darme de baja"... */
export const esBaja = (texto) => {
  const t = normalizar(texto);
  return /^(baja|stop|parar|basta)$/.test(t)
    || /\bdar(me)? de baja\b/.test(t)
    || /\bno (quiero|me manden|me mandes|envien|envies) (mas )?(mensajes|whatsapp)\b/.test(t);
};

/** "hoy no", "no necesito", "nada por hoy"... */
export const esSinPedido = (texto) => {
  // Solo frases completas: "hoy no sé si..." o "hoy no hay 5 kg de nada" NO son "no pido nada".
  const t = normalizar(texto);
  return /^(hoy )?no( gracias| necesito| hace falta| hay| tengo| preciso| voy a pedir)?( nada| por hoy| hoy)?( gracias)?$/.test(t)
    || /^(nada|nada hoy|nada por hoy|por hoy nada|por hoy no|hoy nada|no hoy)( gracias)?$/.test(t);
};

/** Quita saludos, "para mañana", "gracias", emojis y el "y" inicial. Devuelve '' si no queda nada. */
const limpiarRuido = (linea) => {
  let t = normalizarNombre(linea).replace(/[^a-z0-9,./() ]+/g, ' ').replace(/\s+/g, ' ').trim();
  RUIDO.forEach((r) => { t = t.replace(r, ' ').replace(/\s+/g, ' ').trim(); });
  return t.replace(/^y /, '').replace(/^[,./ ]+|[,./ ]+$/g, '');
};

/** "1 carre 1 pechito 5k de recorte" (todo seguido) → un renglón por cada número. */
const partirSeguidos = (linea) => (/^\d/.test(linea)
  ? linea.split(new RegExp(`(?<=[a-z]{3,})\\s+(?=${NUMERO}\\s*[a-z])`))
  : [linea]);

/**
 * Una línea → { texto, cantidad, unidad }. Entiende "10 kg asado", "asado 10 kg", "bondiola10",
 * "30 unidades de ribs". `cantidad` es null si no hay número; `unidad` es null si no se aclaró.
 */
export const separarRenglon = (linea) => {
  const limpia = String(linea ?? '').trim().replace(/\s+/g, ' ');
  if (!limpia) return { texto: '', cantidad: null, unidad: null };

  // Número primero: "10 kg asado", "5k d churrasquito", "8 carre"
  const inicio = limpia.match(new RegExp(`^(${NUMERO})\\s*(?:(${TODAS})\\b)?\\s*(?:(?:de|d)\\b\\s*)?(.+)$`, 'i'));
  if (inicio && /^[a-záéíóúñ]/i.test(inicio[3])) {
    const cantidad = parseKg(inicio[1]);
    if (!Number.isNaN(cantidad)) {
      return { texto: inicio[3].trim(), cantidad, unidad: unidadDe(inicio[2]?.toLowerCase()) };
    }
  }

  // Número al final: "asado 10", "pechito3", "churrasquito 5k"
  const final = limpia.match(new RegExp(`^(.*?)\\s*(${NUMERO})\\s*(?:(${TODAS})(?:\\s+de)?)?$`, 'i'));
  if (final && final[1].trim() && !/\d\s*\/?$/.test(final[1])) {
    const cantidad = parseKg(final[2]);
    if (!Number.isNaN(cantidad)) {
      // "2 cajas bondiolas" y "kg de ribs 4": la unidad puede venir pegada al nombre.
      const texto = final[1].trim().replace(/\s+de$/i, '');
      return { texto, cantidad, unidad: unidadDe(final[3]?.toLowerCase()) };
    }
  }

  return { texto: limpia, cantidad: null, unidad: null };
};

/** El nombre escrito de la forma habitual: "karres" → "carre", "carre de cerdo" → "carre". */
const nombreHabitual = (texto) => texto
  .replace(/ de cerdo$/, '')
  .split(' ')
  .map((p) => VARIANTES.find(([r]) => r.test(p))?.[1] ?? p.replace(/(?<=[aeiou])s$/, ''))
  .join(' ');

/** Primero tal cual está escrito; si no alcanza, con la forma habitual del nombre. */
const reconocer = (texto, catalogo) => {
  const directo = reconocerCorte(texto, catalogo);
  if (directo && MATCH_SEGURO.includes(directo.match)) return directo;
  const habitual = reconocerCorte(nombreHabitual(texto), catalogo);
  return habitual && MATCH_SEGURO.includes(habitual.match) ? { ...habitual, match: 'alias' } : directo;
};

/**
 * Seguridad de un renglón, para mostrarla en la bandeja:
 *   'segura'     → corte reconocido, cantidad y unidad
 *   'revisar'    → falta confirmar el corte (dudoso o nuevo) o no se sabe si son kilos o unidades
 *   'incompleta' → no trae cantidad
 */
const seguridadDe = (rec, cantidad, unidad) => {
  if (cantidad === null || cantidad <= 0) return 'incompleta';
  return unidad && rec && MATCH_SEGURO.includes(rec.match) ? 'segura' : 'revisar';
};

const armarRenglon = (linea, catalogo) => {
  const detalles = linea.match(DETALLES) || [];
  const sinDetalles = linea.replace(DETALLES, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  const partes = separarRenglon(sinDetalles);
  const { cantidad } = partes;
  let { texto, unidad } = partes;
  // "caja bondiola 2" o "2 cajas de bondiolas"
  const conUnidad = texto.match(new RegExp(`^(${TODAS})\\s+(?:de\\s+)?(.+)$`));
  if (!unidad && conUnidad) [unidad, texto] = [unidadDe(conUnidad[1]), conUnidad[2]];
  const habitual = nombreHabitual(texto);
  if (!unidad && cantidad !== null) {
    if (POR_KILO.test(habitual)) unidad = 'kg';
    else if (POR_UNIDAD.test(habitual)) unidad = 'u';
  }
  const rec = texto ? reconocer(texto, catalogo) : null;
  return {
    texto,
    cantidad,
    unidad,
    kg: unidad === 'kg' ? cantidad : null,
    detalle: detalles.map((d) => d.replace(/[()]/g, '')).join(', '),
    corteId: rec?.corteId ?? null,
    corte: rec?.corte ?? null,
    match: rec?.match ?? 'nuevo',
    candidatos: rec?.candidatos ?? [],
    seguridad: seguridadDe(rec, cantidad, unidad),
  };
};

// ── Pedidos escritos de corrido: "quiero pedir 2 pechos 2 carre" ───────────────────────

/** Palabras que acompañan al pedido y no cambian lo que se pide. "no", "sin" o "menos" NO van acá. */
const RELLENO = new Set(('a al anota anotame agendame ademas che con d dame de del el en haceme hace hola la las los '
  + 'manda mandame mandar mandas me necesitaria necesito para pasame pedido pedidos pedir podes podrias por porfa '
  + 'puede quiero queria quisiera si ser tambien te traeme traer traes un una unas unos y e mas cerdo buenas buen dia').split(' '));
const NUMEROS_ESCRITOS = {
  un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12,
};
const ES_NUMERO = new RegExp(`^${NUMERO}$`);
/** Chorizo y morcilla valen como producto aunque falte el tipo: eso se pregunta después. */
const DE_GANCHO = /^(chorizo|morcilla)s?(?: (?:de )?(mezcla|atadas?|bombon(?:es)?|roscas?))?$/;
const MAX_PALABRAS_PRODUCTO = 4;

const esProducto = (frase, catalogo) => {
  if (DE_GANCHO.test(frase)) return true;
  const rec = reconocer(frase, catalogo);
  return rec?.match === 'exacto' || rec?.match === 'alias';
};

/**
 * Busca productos y cantidades en un texto sin separadores y los empareja.
 * Devuelve { renglones } si se entiende todo; { renglones: null, mezclado } si no se puede
 * separar sin adivinar (sobra alguna palabra o no se sabe qué cantidad va con qué producto).
 */
const separarPorProductos = (linea, catalogo) => {
  const detalles = [];
  const palabras = linea
    .replace(DETALLES, (d) => { detalles.push(d.replace(/[()]/g, '')); return ' § '; })
    .replace(/(\d)(?=[a-z])/g, '$1 ')
    .replace(/([a-z])(?=\d)/g, '$1 ')
    .replace(/\b(un )?pedido\b/g, ' ')
    .replace(/[()]/g, ' ')
    .split(' ')
    .filter(Boolean);

  const partes = []; // { q, unidad } o { producto, detalle }
  let unidadSuelta = '';
  let sobra = false;
  let detalle = 0;
  for (let i = 0; i < palabras.length; i += 1) {
    const palabra = palabras[i];
    if (palabra === '§') {
      const ultimo = [...partes].reverse().find((p) => p.producto);
      if (ultimo) ultimo.detalle.push(detalles[detalle]);
      else sobra = true;
      detalle += 1;
      continue;
    }
    // El nombre más largo primero: "chorizo puro cerdo" antes que "chorizo".
    let largo = Math.min(MAX_PALABRAS_PRODUCTO, palabras.length - i);
    while (largo > 0 && !esProducto(palabras.slice(i, i + largo).join(' '), catalogo)) largo -= 1;
    if (largo > 0) {
      partes.push({ producto: [unidadSuelta, palabras.slice(i, i + largo).join(' ')], detalle: [] });
      unidadSuelta = '';
      i += largo - 1;
      continue;
    }
    const numero = ES_NUMERO.test(palabra) ? palabra
      : NUMEROS_ESCRITOS[palabra] && !RELLENO.has(palabras[i + 1]) ? String(NUMEROS_ESCRITOS[palabra]) : null;
    if (numero) {
      const unidad = unidadDe(palabras[i + 1]) ? palabras[i + 1] : '';
      partes.push({ q: numero, unidad });
      if (unidad) i += 1;
    } else if (unidadDe(palabra)) {
      unidadSuelta = palabra;
    } else if (!RELLENO.has(palabra)) {
      sobra = true;
    }
  }

  const productos = partes.filter((p) => p.producto);
  const cantidades = partes.filter((p) => p.q);
  // Con un solo producto y una cantidad, las comas no arreglan nada.
  const fallo = { renglones: null, mezclado: productos.length > 0 && productos.length + cantidades.length >= 3 };
  if (sobra || productos.length === 0) return fallo;

  let pares;
  if (cantidades.length === 0) {
    pares = productos.map((p) => [null, p]);
  } else {
    // Tienen que ir intercalados: "2 pechos 2 carre" o "pechos 2 carre 2".
    if (partes.length !== productos.length * 2) return fallo;
    pares = productos.map((_, n) => {
      const [a, b] = [partes[2 * n], partes[2 * n + 1]];
      return a.q ? [a, b] : [b, a];
    });
    const primeroCantidad = !!partes[0].q;
    if (partes.some((p, n) => !!p.q !== (n % 2 === 0 ? primeroCantidad : !primeroCantidad))) return fallo;
  }

  return {
    renglones: pares.map(([c, p]) => {
      const texto = [c?.q, c?.unidad, ...p.producto, ...p.detalle].filter(Boolean).join(' ');
      return armarRenglon(texto, catalogo);
    }),
  };
};

/** Un tramo del mensaje (entre comas, renglones o "y") → uno o más renglones de pedido. */
const renglonesDeTramo = (tramo, catalogo) => {
  const entero = armarRenglon(tramo, catalogo);
  if (entero.corteId && !/\d/.test(entero.texto)) return [entero];
  const separado = separarPorProductos(tramo, catalogo);
  if (separado.renglones) return separado.renglones;
  const partidos = partirSeguidos(tramo).map((linea) => armarRenglon(linea, catalogo));
  // Hay productos pero no se sabe cómo separarlos: el bot pide que se escriba con comas.
  if (separado.mezclado && partidos.some((r) => !r.corteId)) {
    return partidos.map((r) => ({ ...r, sinSeparar: true }));
  }
  return partidos;
};

const renglonesDe = (texto, catalogo) => String(texto ?? '')
  .split(SEPARADORES)
  .map(limpiarRuido)
  .filter(Boolean)
  .flatMap((tramo) => renglonesDeTramo(tramo, catalogo))
  .filter((r) => r.texto || r.cantidad !== null);

/**
 * Un cambio sobre un pedido ya escrito: "que sean 7 bondiolas", "y 3 bondiolas", "pechito no".
 * Devuelve { accion: 'cambiar' | 'agregar' | 'quitar', renglon } o null si no es un cambio.
 */
export const interpretarCambio = (texto, catalogo = []) => {
  const t = limpiarRuido(String(texto ?? '').trim());
  if (!t || /\n|;/.test(String(texto).trim())) return null;
  const formas = [
    ['cambiar', /^(?:que sean|que sea|mejor que sean|poneme|ponele|cambiame a) (.+)$/],
    ['cambiar', /^(.+?) que sean (\d.*)$/],
    ['quitar', /^(?:sacame|saca|sacale|quitame|borrame|sin) (?:el |la |los |las )?(.+)$/],
    ['quitar', /^(.+) no$/],
    ['agregar', /^(?:agregame|agrega|agregale|sumame|suma|sumale) (.+)$/],
    ['agregar', /^(.+?) (?:tambien|mas)(?: si puede ser)?$/],
  ];
  // "Y 3 bondiolas": el "y" inicial indica que se suma al pedido.
  const conY = /^\s*y\s+\d/i.test(String(texto));
  for (const [accion, forma] of conY ? [['agregar', /^(.+)$/], ...formas] : formas) {
    const m = t.match(forma);
    if (m) {
      const pedido = m.slice(1).join(' ').replace(/^(los|las) /, '');
      const renglon = armarRenglon(pedido, catalogo);
      if (renglon.texto) return { accion, renglon };
    }
  }
  return null;
};

/**
 * Interpreta un mensaje entrante.
 *   tipo: 'baja' | 'sinPedido' | 'pedido' | 'audio' | 'imagen' | 'vacio' | 'otro'
 *   renglones: [{ texto, cantidad, unidad, kg, detalle, corteId, corte, match, candidatos, seguridad }]
 *   unidad: 'kg' | 'u' | 'caja' | 'cajon' | 'gancho' | null; `kg` solo tiene valor si la unidad es 'kg'.
 * Un mensaje es 'pedido' si al menos un renglón trae cantidad. Si no, es 'otro': una pregunta o
 * texto suelto que el bot trata con el menú o con las preguntas frecuentes.
 * `media` es el tipo de adjunto ('audio' | 'imagen') cuando el mensaje no trae texto.
 */
export const interpretarRespuesta = (texto, catalogo = [], { media = null } = {}) => {
  if (media === 'audio') return { tipo: 'audio', renglones: [] };
  if (media === 'imagen') return { tipo: 'imagen', renglones: [] };

  const limpio = String(texto ?? '').trim();
  if (!limpio) return { tipo: 'vacio', renglones: [] };
  if (esBaja(limpio)) return { tipo: 'baja', renglones: [] };
  if (esSinPedido(limpio)) return { tipo: 'sinPedido', renglones: [] };

  const renglones = renglonesDe(limpio, catalogo);
  // Un rango ("120/140 churrasco") también es un pedido, pero lo confirma una persona.
  const hayCantidad = renglones.some((r) => (r.cantidad !== null && r.cantidad > 0 && r.texto)
    || /^\d+ ?\/ ?\d+ [a-z]/.test(r.texto)
    // Mezclado y sin poder separarlo: también es un pedido (una pregunta, no).
    || (r.sinSeparar && /\d/.test(r.texto) && !limpio.includes('?')));
  return { tipo: hayCantidad ? 'pedido' : 'otro', renglones: hayCantidad ? renglones : [] };
};
