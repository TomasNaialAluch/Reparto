// Reglas de venta mayorista: por pieza o por gancho. Lo que el cliente pide se anota literal; solo se
// corrige cuando pide menos de lo que pesa una pieza (o el gancho o medio gancho) o falta aclarar el tipo.
// Son reglas fijas: la IA no decide pesos ni mínimos. Los pesos salen de pesos.js.
import { interpretarRespuesta } from './compartido/interpretarRespuesta.js';
import { normalizarNombre } from './compartido/nombres.js';
import { pesoDePieza, porPaquete } from './pesos.js';

/** Productos de gancho. `medio`: se puede pedir medio gancho; `pesaMedio`: cómo se lo explica al cliente. */
const FAMILIAS = {
  chorizo: {
    nombre: 'Chorizo',
    pregunta: '¿Qué chorizo querés?',
    tipos: {
      mezcla: { rotulo: 'mezcla', medio: true, pesaMedio: '5 a 6' },
      bombon: { rotulo: 'bombón', medio: true, pesaMedio: '3' },
    },
  },
  morcilla: {
    nombre: 'Morcilla',
    pregunta: '¿Qué morcilla querés?',
    tipos: {
      atada: { rotulo: 'atada', medio: false },
      bombon: { rotulo: 'bombón', medio: false },
      rosca: { rotulo: 'rosca', medio: false },
    },
  },
};
const SUELTOS = [/^salchichas?( frescas?)?$/, /^ochi$/, /^(chorizo )?puro( cerdo)?$/];

const limpiar = (t) => normalizarNombre(t ?? '').replace(/[¡!¿?.()]/g, ' ').replace(/ de cerdo\b/g, '').replace(/\s+/g, ' ').trim();
const GENERICO = /^(chorizo|morcilla)s?(?: (?:de )?(mezcla|atadas?|bombon(?:es)?|roscas?))?$/;
const TIPO = /\b(mezcla|atadas?|bombon(?:es)?|roscas?)\b/;
const tipoDe = (palabra) => (palabra ? palabra.replace(/^bombones$/, 'bombon').replace(/^(atada|rosca)s$/, '$1') : null);
const fmt = (n) => String(n).replace('.', ',');

// Muletillas de quien se corrige ("perdón, 2 carré"): se sacan solo si atrás viene una cantidad.
const CORRECCION = /^\s*(?:(?:uy|ay|no|perd[oó]n(?:ame)?|disculp[aá](?:me)?|me equivoqu[eé]|quise decir|quiero decir|en realidad|mejor|era|eran)(?![a-záéíóúñ])[\s,.:;!]*)+(?=\d|(?:un|una|dos|tres|cuatro|cinco|seis|medio|quiero|mandame|dame)\b)/i;

/**
 * Deja el texto como lo entiende el lector de pedidos: sin la muletilla de corrección y con "medio gancho" y
 * "un gancho" en número.
 */
export const prepararTexto = (texto) => String(texto ?? '')
  .replace(CORRECCION, '')
  // "2 paquetes de viena": la viena ya se cuenta por paquete.
  .replace(/\bpaquetes?\s+(?:de\s+)?(?=(?:salchichas?\s+(?:de\s+)?)?viena)/gi, '')
  .replace(/\bun (?=(?:salchichas?\s+(?:de\s+)?)?viena)/gi, '1 ')
  .replace(/\b(?:un )?gancho y medio\b/gi, '1,5 gancho')
  .replace(/\bmedio gancho\b/gi, '0,5 gancho')
  .replace(/\bun gancho\b/gi, '1 gancho');

/** { familia, tipo } si es chorizo, morcilla u otro producto de gancho; null si no. */
const productoDeGancho = (r) => {
  const escrito = GENERICO.exec(limpiar(r.texto));
  const delCorte = GENERICO.exec(limpiar(r.corte));
  const m = escrito || delCorte;
  if (m && FAMILIAS[m[1]]) {
    // Si escribió solo "chorizo", un parecido del catálogo no alcanza para elegirle el tipo.
    const guardado = r.match === 'parcial' && escrito ? null : delCorte?.[2];
    const tipo = tipoDe(escrito?.[2] || guardado);
    return { familia: m[1], tipo: FAMILIAS[m[1]].tipos[tipo] ? tipo : null };
  }
  const nombre = limpiar(r.corte || r.texto);
  return SUELTOS.some((s) => s.test(nombre)) ? { familia: null, tipo: null } : null;
};

/** El nombre del producto con su tipo, como figura en el catálogo si está cargado. */
const conTipo = (r, familia, tipo, catalogo) => {
  const buscado = `${familia} ${tipo}`;
  const cargado = catalogo.find((c) => limpiar(c.nombre) === buscado);
  const nombre = cargado?.nombre || `${FAMILIAS[familia].nombre} ${FAMILIAS[familia].tipos[tipo].rotulo}`;
  return { ...r, texto: buscado, corte: nombre, corteId: cargado?.id ?? null, match: 'exacto' };
};

/**
 * Un renglón contra las reglas. Devuelve { renglon } si se puede anotar, { duda } si hay que preguntar,
 * o { resto } si no es algo que estas reglas sepan resolver.
 */
export const revisarRenglon = (r, catalogo = []) => {
  const gancho = productoDeGancho(r);
  if (gancho) {
    const { familia, tipo } = gancho;
    if (familia && !tipo) return { duda: { motivo: 'tipo', familia, renglon: r } };
    const renglon = familia ? conTipo(r, familia, tipo, catalogo) : r;
    if (renglon.unidad === 'caja' || renglon.unidad === 'cajon') return { resto: r };
    const peso = pesoDePieza(renglon.corte || renglon.texto);
    const medio = !!familia && FAMILIAS[familia].tipos[tipo].medio;
    const minimo = medio ? 0.5 : 1;
    const n = renglon.cantidad;
    const sirve = (renglon.unidad === 'gancho' && n >= minimo && Number.isInteger(n / minimo))
      || (renglon.unidad === 'kg' && n >= peso * minimo);
    if (sirve) {
      return { renglon: { ...renglon, kg: renglon.unidad === 'kg' ? n : null, seguridad: 'segura' } };
    }
    return {
      duda: {
        motivo: 'gancho', familia, renglon, peso, medio,
        pesaMedio: medio ? FAMILIAS[familia].tipos[tipo].pesaMedio : null,
      },
    };
  }

  // Por pieza: solo si el corte se reconoció sin dudas.
  const peso = r.corteId ? pesoDePieza(r.corte) : null;
  if (peso === null || !(r.cantidad > 0)) return r.seguridad === 'segura' ? { renglon: r } : { resto: r };
  if (r.unidad === 'kg' && r.cantidad < peso) return { duda: { motivo: 'pieza', renglon: r, peso } };
  // Un número solo ("2 jamón") es por unidad: es como piden los carniceros.
  if (!r.unidad && ['exacto', 'alias', 'parcial'].includes(r.match)) {
    return { renglon: { ...r, unidad: 'u', seguridad: 'segura' } };
  }
  return r.seguridad === 'segura' ? { renglon: r } : { resto: r };
};

export const revisarPedido = (renglones, catalogo = []) => {
  const salida = { listos: [], dudas: [], resto: [] };
  renglones.forEach((r) => {
    const { renglon, duda, resto } = revisarRenglon(r, catalogo);
    if (renglon) salida.listos.push(renglon);
    if (duda) salida.dudas.push(duda);
    if (resto) salida.resto.push(resto);
  });
  return salida;
};

// Criterio para separar minorista de mayorista. Por mayor se vende por pieza: quien pide todo en kilos y
// junta menos que esto está comprando para la casa.
export const TOPE_MINORISTA_KG = 5;

const KILOS_EN_LETRAS = { un: 1, uno: 1, dos: 2, tres: 3, cuatro: 4 };
const CANTIDAD = /(\d+(?:[.,]\d+)?)\s*(kgs?\b|kilos?\b|kilogramos?\b|k\b)?/g;

/**
 * true si el mensaje es claramente un pedido por menor: todas las cantidades están en kilos y juntan
 * menos que el tope. Se mira el texto, así vale también para cortes que no están en el catálogo.
 * Un número sin "kg" (piezas, ganchos) alcanza para no tratarlo como minorista.
 */
export const esPedidoMinorista = (texto) => {
  const t = String(texto ?? '').toLowerCase()
    .replace(/\b(un|uno|dos|tres|cuatro) (?=kilo|kg)/g, (_, palabra) => `${KILOS_EN_LETRAS[palabra]} `);
  // Una pregunta ("¿cuánto sale 1 kg?") no es un pedido.
  if (/\?|\b(cuanto|cuánto|precio)\b/.test(t)) return false;
  const cantidades = [...t.matchAll(CANTIDAD)];
  return cantidades.length > 0 && cantidades.every((c) => c[2])
    && cantidades.reduce((total, c) => total + Number(c[1].replace(',', '.')), 0) < TOPE_MINORISTA_KG;
};

/** "morcilla" o "quiero chorizo bombón", sin cantidad: devuelve el renglón para preguntar lo que falta. */
export const pedidoSinCantidad = (texto) => {
  const t = limpiar(texto).replace(/^(?:(?:quiero|quisiera|dame|mandame|necesito|agregame|y) )+/, '');
  if (!GENERICO.test(t) && !SUELTOS.some((s) => s.test(t))) return null;
  return {
    texto: t, cantidad: null, unidad: null, kg: null, detalle: '',
    corteId: null, corte: null, match: 'nuevo', seguridad: 'incompleta',
  };
};

/** La pregunta o corrección que corresponde a una duda. */
export const preguntaDe = (duda) => {
  const { motivo, familia, renglon, peso, medio, pesaMedio } = duda;
  if (motivo === 'tipo') {
    const { pregunta, tipos } = FAMILIAS[familia];
    const lista = Object.entries(tipos)
      .map(([tipo, d]) => `• ${d.rotulo[0].toUpperCase()}${d.rotulo.slice(1)}: gancho de unos ${fmt(pesoDePieza(`${familia} ${tipo}`))} kg`)
      .join('\n');
    const venta = Object.values(tipos).some((d) => d.medio) ? 'Se vende por gancho o medio gancho.' : 'Se vende por gancho.';
    return `${pregunta}\n${lista}\n\n${venta}`;
  }
  const nombre = renglon.corte || renglon.texto;
  const pidioKilos = renglon.unidad === 'kg' ? `No te podemos vender ${fmt(renglon.cantidad)} kg de ${nombre}. ` : '';
  if (motivo === 'gancho') {
    const formas = medio
      ? `por gancho (unos ${fmt(peso)} kg) o medio gancho (unos ${pesaMedio} kg)`
      : `por gancho entero (unos ${fmt(peso)} kg)`;
    const sujeto = pidioKilos ? 'Se vende' : `${nombre} se vende`;
    return `${pidioKilos}${sujeto} ${formas}. ¿Cuántos ganchos querés?`;
  }
  if (porPaquete(nombre)) {
    return `${pidioKilos}Se vende por paquete, de unos ${fmt(peso)} kg.\n¿Cuántos paquetes de ${nombre} querés?`;
  }
  return `${pidioKilos}Vendemos por pieza, y cada pieza de ${nombre} pesa unos ${fmt(peso)} kg o más.\n¿Cuántas piezas querés? También podés pedir en kilos, desde ${fmt(peso)} kg.`;
};

const NUMEROS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
const QUITAR = /^(no|nada|ninguno|ninguna|no quiero|dejalo|deja|sacalo|sacala|sin eso|cancelalo)( gracias)?$/;
const ACEPTA = /^(si|dale|ok|bueno|joya)$/;

/** "2", "un gancho", "medio", "12 kg" → { cantidad, unidad } o null. */
const cantidadDe = (texto, unidadPorDefecto) => {
  const t = limpiar(texto).replace(/(\d) (\d)/g, '$1.$2');
  if (/\bgancho y medio\b/.test(t)) return { cantidad: 1.5, unidad: 'gancho' };
  if (/\bmedi[oa]\b/.test(t) && !/\bmedi[oa] (kg|kilo)/.test(t)) return { cantidad: 0.5, unidad: 'gancho' };
  const m = /(\d+(?:[.,]\d+)?)\s*(kgs?\b|kilos?\b|k\b)?/.exec(prepararTexto(texto).toLowerCase());
  if (m) return { cantidad: Number(m[1].replace(',', '.')), unidad: m[2] ? 'kg' : unidadPorDefecto };
  const palabra = t.split(' ').find((p) => NUMEROS[p]);
  if (palabra) return { cantidad: NUMEROS[palabra], unidad: unidadPorDefecto };
  return ACEPTA.test(t) ? { cantidad: 1, unidad: unidadPorDefecto } : null;
};

const mismoProducto = (a, b) => {
  const nombre = (r) => limpiar(r.corte || r.texto).split(' ')[0].replace(/s$/, '');
  return (!!a.corteId && a.corteId === b.corteId) || nombre(a) === nombre(b);
};

/**
 * Lo que contesta el cliente a la duda actual. Devuelve:
 *   { quitar: true }                    no lo quiere
 *   { renglones: [...], reemplaza }     mandó productos (corrigen el que está en duda o se suman)
 *   { renglon }                         completó el tipo o la cantidad
 *   null                                no se entendió
 */
export const interpretarAclaracion = (texto, duda, catalogo = []) => {
  const t = limpiar(texto);
  if (QUITAR.test(t)) return { quitar: true };

  const tipo = duda.motivo === 'pieza' ? null : tipoDe(TIPO.exec(t)?.[1]);
  const sirveTipo = !!tipo && !!FAMILIAS[duda.familia]?.tipos[tipo];
  const leidos = interpretarRespuesta(prepararTexto(texto), catalogo).renglones
    .filter((r) => r.corteId || productoDeGancho(r));
  const otros = leidos.filter((r) => !mismoProducto(r, duda.renglon));
  // "2 de rosca" contesta la pregunta; no es un producto aparte.
  const soloTipo = sirveTipo && otros.every((r) => !r.corteId || limpiar(r.corte).startsWith(duda.familia))
    && !/\b(chorizo|salchicha)/.test(duda.familia === 'morcilla' ? t : '')
    && !/\bmorcilla/.test(duda.familia === 'chorizo' ? t : '');
  if (!soloTipo && leidos.length > 0) {
    return { renglones: leidos, reemplaza: otros.length < leidos.length };
  }

  const dicho = cantidadDe(texto, duda.motivo === 'pieza' ? 'u' : 'gancho');
  if (duda.motivo === 'tipo') {
    if (!sirveTipo) return null;
    const base = conTipo(duda.renglon, duda.familia, tipo, catalogo);
    // Se conserva lo que ya había dicho en kilos o ganchos; "1 morcilla" no dice cuántos ganchos.
    const previo = ['kg', 'gancho'].includes(base.unidad) ? {} : { cantidad: null, unidad: null };
    return { renglon: { ...base, ...previo, ...(dicho || {}) } };
  }
  return dicho ? { renglon: { ...duda.renglon, ...dicho } } : null;
};
