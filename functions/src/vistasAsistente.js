// Respuestas del asistente que se tocan, para la app de gerentes: la grilla de pedidos, un pedido con sus kilos para
// completar, y varios pedidos dictados juntos para elegir y mandar a un reparto. Acá solo se decide qué mostrar: la app lee
// los pedidos en vivo y guarda con src/acciones/pedidos.js. Nada de esto escribe en la base.
import { crearBuscadorPedidos, nombra, repartosQue } from './buscarPedidos.js';
import { normalizarNombre } from './compartido/nombres.js';
import { nombreReparto } from './compartido/repartosPedidos.js';

const MAX_PEDIDOS = 40;
const MAX_RENGLONES = 60;
const LIMITE_KG = 5000;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const limpio = (x) => normalizarNombre(String(x ?? ''));
const diaValido = (f, hoy) => {
  const d = f ? String(f) : hoy;
  return DIA.test(d) && !Number.isNaN(Date.parse(d)) ? d : null;
};
const esAviso = (r) => String(r?.texto || '').startsWith('⚠');
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'sin', 'kg', 'kilo', 'kilos', 'un', 'una']);
const palabras = (t) => limpio(t).split(/[^a-z0-9ñ]+/).filter((p) => p.length > 1 && !/^\d+$/.test(p) && !VACIAS.has(p)).map((p) => p.replace(/s$/, ''));

/** Los renglones del pedido que nombran ese corte. Gana el que dice exactamente lo mismo ("asado" antes que "tapa de asado"). */
export const renglonesQue = (renglones, corte) => {
  const buscadas = palabras(corte);
  if (!buscadas.length) return [];
  const hallados = renglones.filter((r) => !esAviso(r)).map((r) => ({ r, p: palabras(r.texto) })).filter(({ p }) => buscadas.every((b) => p.includes(b)));
  const justos = hallados.filter(({ p }) => p.length === buscadas.length);
  return (justos.length ? justos : hallados).map(({ r }) => r);
};

/** La ficha de quien se dictó: una sola, varias para elegir, o ninguna (queda anotado el nombre, sin ficha). */
const fichaDe = (clientes, dicho) => {
  const n = limpio(dicho);
  const nombres = (c) => [c.nombre, ...(c.alias || [])].map(limpio);
  const exactos = clientes.filter((c) => nombres(c).includes(n));
  const cand = exactos.length ? exactos : clientes.filter((c) => nombres(c).some((x) => nombra(x, n)));
  if (cand.length === 1) return { cliente: cand[0].nombre, clienteId: cand[0].id };
  if (cand.length) return { cliente: dicho, clienteId: null, opciones: cand.slice(0, 8).map((c) => ({ id: c.id, nombre: c.nombre })) };
  return { cliente: dicho, clienteId: null, sinFicha: true };
};

export const crearVistas = ({ db, hoy, acciones, idAccion }) => {
  const buscador = crearBuscadorPedidos({ db });
  const mostrar = (datos) => { const v = { tipo: 'vista', vista: 'pedidos', id: idAccion(), ...datos }; acciones.push(v); return v; };

  return {
    /** La misma vista, para cuando se manda algo al monitor del local. */
    alMostrarEnMonitor: ({ fecha, repartoId, pedidosIds }) => mostrar({ fecha, repartoId, pedidosIds, forma: 'grilla', enMonitor: true }),

    async mostrar_pedidos({ fecha, reparto, clientes, forma } = {}) {
      const dia = diaValido(fecha, hoy);
      if (!dia) return { error: 'La fecha no es válida (tiene que ser AAAA-MM-DD).' };
      const r = await buscador.buscar({ fecha: dia, reparto, clientes });
      if (r.error) return r;
      mostrar({ fecha: dia, repartoId: r.elegido?.id || null, pedidosIds: r.ids, forma: forma === 'lista' ? 'lista' : 'grilla' });
      return { ok: true, hayEseDia: r.pedidos.length, mensaje: 'Ya lo tiene en el celular, para tocar y completar. Contestá una frase corta, sin enumerar los pedidos.' };
    },

    async anotar_kilos({ cliente, fecha, kilos } = {}) {
      const dia = diaValido(fecha, hoy);
      if (!dia) return { error: 'La fecha no es válida (tiene que ser AAAA-MM-DD).' };
      if (!limpio(cliente)) return { error: 'Falta de qué cliente son los kilos.' };
      const dichos = (Array.isArray(kilos) ? kilos : []).slice(0, MAX_RENGLONES);
      if (!dichos.length) return { error: 'Faltan los kilos.' };
      const r = await buscador.buscar({ fecha: dia, clientes: [cliente] });
      if (r.error) return r;
      const suyos = r.pedidos.filter((p) => r.ids.includes(p.id) && !p.boletaId && p.estado !== 'entregado');
      if (!suyos.length) return { error: 'Ese pedido ya tiene su boleta o ya salió: los kilos no se cambian desde acá.' };
      const propuestos = {};
      let pedido = null;
      for (const k of dichos) {
        const kg = Math.round((Number(k?.kg) || 0) * 1000) / 1000;
        if (!(kg > 0) || kg > LIMITE_KG) return { error: `Los kilos de "${k?.corte}" no son válidos. Preguntáselos.` };
        const hallados = suyos.filter((p) => !pedido || p.id === pedido.id).flatMap((p) => renglonesQue(p.renglones || [], k.corte).map((x) => ({ p, x })))
          .filter(({ x }) => propuestos[x.id] === undefined);
        // Si el mismo corte está dos veces y uno ya se pesó, es el otro.
        const sinPesar = hallados.filter(({ x }) => !x.kg);
        const quedan = sinPesar.length ? sinPesar : hallados;
        if (quedan.length !== 1) {
          return { error: quedan.length ? `"${k.corte}" está en más de un renglón. Preguntale cuál.` : `El pedido no tiene "${k.corte}". Preguntale a cuál se refiere.`, renglones: suyos.flatMap((p) => (p.renglones || []).filter((x) => !esAviso(x)).map((x) => x.texto)) };
        }
        pedido = quedan[0].p;
        propuestos[quedan[0].x.id] = String(kg).replace('.', ',');
      }
      mostrar({ fecha: dia, repartoId: null, pedidosIds: [pedido.id], forma: 'grilla', propuestos });
      return { ok: true, pedido: pedido.cliente, mensaje: 'Le quedó el pedido abierto con esos kilos puestos. Todavía NO se guardaron: los guarda ella con un toque. Decíselo en una frase corta.' };
    },

    async proponer_pedidos({ fecha, reparto, pedidos } = {}) {
      const dia = diaValido(fecha, hoy);
      if (!dia) return { error: 'La fecha no es válida (tiene que ser AAAA-MM-DD).' };
      const dichos = (Array.isArray(pedidos) ? pedidos : []).map((p) => ({
        cliente: String(p?.cliente || '').trim().slice(0, 120), notas: String(p?.notas || '').trim().slice(0, 300),
        renglones: (Array.isArray(p?.renglones) ? p.renglones : []).map((x) => String(x || '').trim().slice(0, 200)).filter(Boolean),
      })).filter((p) => p.cliente || p.renglones.length);
      if (!dichos.length) return { error: 'Faltan los pedidos: de quién es cada uno y qué pidió.' };
      if (dichos.length > MAX_PEDIDOS || dichos.some((p) => p.renglones.length > MAX_RENGLONES)) return { error: 'Son demasiados juntos: que los pase en partes.' };
      const sinNombre = dichos.find((p) => !p.cliente);
      if (sinNombre) return { error: `Falta de quién es el pedido de ${sinNombre.renglones.join(', ')}.` };
      const vacio = dichos.find((p) => !p.renglones.length);
      if (vacio) return { error: `Falta qué pidió ${vacio.cliente}.` };
      const [fichas, delDia, repartos] = await Promise.all([buscador.leerFichas(), buscador.delDia('pedidos', dia), buscador.delDia('pedidos_repartos', dia)]);
      const clientes = fichas.filter((c) => c.roles?.cliente && c.activo !== false);
      const elegidos = limpio(reparto) ? repartosQue(repartos, reparto) : [];
      if (elegidos.length > 1) return { error: 'Hay más de un reparto así. Preguntale cuál.', opciones: repartos.map(nombreReparto) };
      const lista = dichos.map((p, i) => {
        const quien = fichaDe(clientes, p.cliente);
        const ya = delDia.some((x) => x.estado !== 'entregado' && (quien.clienteId ? x.clienteId === quien.clienteId : limpio(x.cliente) === limpio(quien.cliente)));
        return { n: i + 1, ...quien, renglones: p.renglones, notas: p.notas, elegido: true, ...(ya ? { yaTiene: true } : {}) };
      });
      const soloNumero = /^(?:reparto\s*)?\d+$/.test(limpio(reparto));
      acciones.push({
        tipo: 'app', kind: 'pedidos_varios', id: idAccion(),
        resumen: lista.length === 1 ? `Pedido de ${lista[0].cliente}` : `${lista.length} pedidos`,
        datos: {
          fecha: dia, pedidos: lista,
          // A dónde van: un reparto que ya está, uno nuevo (si lo nombró y no existe), o lo elige en la tarjeta.
          destino: elegidos[0]?.id || (limpio(reparto) ? 'nuevo' : ''), descripcion: limpio(reparto) && !elegidos.length && !soloNumero ? String(reparto).trim().slice(0, 80) : '',
        },
      });
      const dudas = lista.filter((p) => p.opciones).map((p) => p.cliente);
      return { ok: true, mensaje: `Quedó la lista para revisar, elegir y guardar. Todavía NO se guardó nada.${dudas.length ? ` En la misma tarjeta elige quién es: ${dudas.join(', ')}.` : ''} Contestá una sola frase corta, sin repetir los pedidos ni preguntar nada.` };
    },
  };
};

const FECHA = { type: 'STRING', description: 'YYYY-MM-DD. Si no la dijo, hoy.' };
export const DECLARACIONES_VISTAS = [
  {
    name: 'mostrar_pedidos',
    description: 'Muestra en el celular los pedidos de un día para tocarlos y cargar los kilos a mano. Sirve para "mostrame la grilla", "la lista de pedidos", "los del reparto 1", "abrime el pedido de Ana". Solo mira: no cambia nada. Si dice "en pantalla", "en la tele" o "en el monitor", usá cambiar_pantalla (que también lo deja en el celular).',
    parameters: {
      type: 'OBJECT',
      properties: {
        fecha: FECHA,
        reparto: { type: 'STRING', description: 'Solo los de este reparto: su número o su descripción. Opcional.' },
        clientes: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Solo los pedidos de estos clientes, como los nombró. Opcional.' },
        forma: { type: 'STRING', description: 'grilla o lista, según lo que pidió. Si no dijo, grilla.' },
      },
    },
  },
  {
    name: 'anotar_kilos',
    description: 'Pone los kilos pesados de uno o varios cortes en el pedido de un cliente ("la nalga de Ana pesó 12 y medio"). Buscá directo con esta herramienta: no hace falta consultar antes. Deja el pedido abierto con esos kilos para que la persona los guarde.',
    parameters: {
      type: 'OBJECT',
      properties: {
        cliente: { type: 'STRING', description: 'Como lo nombró.' }, fecha: FECHA,
        kilos: { type: 'ARRAY', items: { type: 'OBJECT', properties: { corte: { type: 'STRING' }, kg: { type: 'NUMBER' } }, required: ['corte', 'kg'] } },
      },
      required: ['cliente', 'kilos'],
    },
  },
  {
    name: 'proponer_pedidos',
    description: 'Prepara uno o MUCHOS pedidos dictados juntos, y opcionalmente el reparto al que van. Pasalos todos en una sola llamada, aunque algún nombre sea dudoso: la persona lo resuelve tocando. NO guarda: queda una lista para elegir, corregir y mandar al reparto.',
    parameters: {
      type: 'OBJECT',
      properties: {
        fecha: { type: 'STRING', description: 'YYYY-MM-DD del día de entrega. Si no la dijo, hoy.' },
        reparto: { type: 'STRING', description: 'Número o nombre del reparto, solo si lo dijo.' },
        pedidos: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              cliente: { type: 'STRING', description: 'Como lo nombró.' },
              renglones: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Un renglón por producto, tal cual lo pidió: "20 kg de nalga".' },
              notas: { type: 'STRING', description: 'Solo si aclaró algo.' },
            },
            required: ['cliente', 'renglones'],
          },
        },
      },
      required: ['pedidos'],
    },
  },
];

export const INSTRUCCIONES_VISTAS = `Esta app muestra respuestas que se tocan. Usalas siempre que se pueda en vez de contestar con texto:
- Pedidos dictados, uno o varios: proponer_pedidos, todos en una sola llamada. No preguntes de a uno. Si después suma o corrige alguno, pasá solo los que se suman o cambian (el pedido corregido, entero): la app los junta con los que ya estaban.
- "Mostrame la grilla / la lista / los pedidos / el pedido de…": mostrar_pedidos. No los enumeres en el texto.
- "Mostrame en pantalla…" o "en la tele…": cambiar_pantalla.
- Kilos dictados: anotar_kilos, sin buscar antes.
- Si pide varias cosas en un mismo mensaje, llamá a todas las herramientas juntas.`;
