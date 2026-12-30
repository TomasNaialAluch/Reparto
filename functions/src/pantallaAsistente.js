// El asistente maneja el monitor del negocio: escribe la orden en `pantallas/monitor` y el monitor la muestra al instante.
// Es lo único que se hace sin tarjeta para confirmar: no cambia ningún dato, solo lo que se ve. La boleta de un cliente no
// va por acá: esa se confirma (acción pantalla_boleta), porque se lee en voz alta.
import { nombreReparto } from './compartido/repartosPedidos.js';
import { normalizarNombre } from './compartido/nombres.js';
import {
  COLECCION_PANTALLAS, ID_MONITOR, ID_PRESENCIA, monitorAbierto, ordenApagada, ordenPlanta, ordenPublicidad,
} from './compartido/ordenPantalla.js';

const QUE = ['pedidos', 'repartos', 'publicidad', 'apagada'];
const MAX_DIA = 600;

export const crearPantalla = ({ db, hoy }) => {
  const delDia = async (coleccion, fecha) => (await db.collection(coleccion).where('fecha', '==', fecha).limit(MAX_DIA).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const mandar = async (orden, queSeVe) => {
    const pantallas = db.collection(COLECCION_PANTALLAS);
    await pantallas.doc(ID_MONITOR).set(orden);
    const p = await pantallas.doc(ID_PRESENCIA).get();
    const abierta = p.exists && monitorAbierto(p.data());
    return {
      ok: true, seVe: queSeVe, pantallaAbierta: abierta,
      mensaje: abierta ? 'Ya se ve en el monitor.' : 'Quedó pedido, pero el monitor del local no está abierto: decíselo. Se va a ver cuando lo abran.',
    };
  };

  return {
    async cambiar_pantalla({ mostrar, fecha, reparto, clientes } = {}) {
      if (!QUE.includes(mostrar)) return { error: `Decí qué mostrar: ${QUE.join(', ')}.` };
      if (mostrar === 'apagada') return mandar(ordenApagada(), 'en negro');
      if (mostrar === 'publicidad') return mandar(ordenPublicidad(), 'publicidad');

      const dia = fecha ? String(fecha) : hoy;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || Number.isNaN(Date.parse(dia))) return { error: 'La fecha no es válida (tiene que ser AAAA-MM-DD).' };
      if (dia < hoy) return { error: 'La pantalla muestra los pedidos de hoy en adelante, no los de un día que ya pasó.' };
      const nombres = (Array.isArray(clientes) ? clientes : [clientes]).map((c) => normalizarNombre(String(c || ''))).filter(Boolean);
      const pedidoReparto = normalizarNombre(String(reparto ?? ''));
      const [pedidos, repartos] = await Promise.all([delDia('pedidos', dia), delDia('pedidos_repartos', dia)]);

      let elegido = null;
      if (pedidoReparto) {
        const numero = /^(?:reparto\s*)?(\d+)$/.exec(pedidoReparto)?.[1];
        const hallados = repartos.filter((r) => (numero ? Number(r.numero) === Number(numero) : normalizarNombre(nombreReparto(r)).includes(pedidoReparto)));
        if (hallados.length !== 1) return { error: hallados.length ? 'Hay más de un reparto así. Preguntale cuál.' : 'No encuentro ese reparto ese día.', opciones: repartos.map(nombreReparto) };
        [elegido] = hallados;
      }
      const pedidosIds = [];
      for (const n of nombres) {
        const suyos = pedidos.filter((p) => normalizarNombre(p.cliente || '').includes(n));
        const distintos = [...new Set(suyos.map((p) => p.cliente))];
        if (!distintos.length) return { error: `No hay ningún pedido de "${n}" ese día. Preguntale cuál es.`, opciones: [...new Set(pedidos.map((p) => p.cliente))].slice(0, 30) };
        const exacto = distintos.filter((c) => normalizarNombre(c) === n);
        if (distintos.length > 1 && exacto.length !== 1) return { error: `Hay varios clientes que coinciden con "${n}". Preguntale cuál es.`, opciones: distintos.slice(0, 10) };
        pedidosIds.push(...suyos.filter((p) => p.cliente === (exacto[0] || distintos[0])).map((p) => p.id));
      }
      const vista = elegido || pedidosIds.length ? 'pedidos' : mostrar;
      const queSeVe = pedidosIds.length ? `el pedido de ${[...new Set(pedidos.filter((p) => pedidosIds.includes(p.id)).map((p) => p.cliente))].join(', ')}`
        : elegido ? nombreReparto(elegido) : `${vista} del ${dia}`;
      const r = await mandar(ordenPlanta({ vista, fecha: dia, repartoId: elegido?.id, pedidosIds: [...new Set(pedidosIds)] }), queSeVe);
      return { ...r, hayEseDia: { pedidos: pedidos.length, repartos: repartos.length } };
    },
  };
};

export const DECLARACIONES_PANTALLA = [{
  name: 'cambiar_pantalla',
  description: 'Cambia YA lo que se ve en el monitor del local (no es la pantalla del teléfono ni de la computadora de quien pregunta). Sirve para "mostrame en pantalla los pedidos de hoy", "mostrá el reparto 2", "mostrá el pedido de Ana", "volvé a publicidad" y "apagá la pantalla". No cambia ningún dato y no lleva tarjeta. Para una boleta o factura no: usá preparar_accion con pantalla_boleta.',
  parameters: {
    type: 'OBJECT',
    properties: {
      mostrar: { type: 'STRING', description: 'pedidos, repartos (cómo va cada uno), publicidad (lo de los clientes: la página, el chat, noticias) o apagada.' },
      fecha: { type: 'STRING', description: 'YYYY-MM-DD, para pedidos o repartos. Si no la dijo, hoy.' },
      reparto: { type: 'STRING', description: 'Solo los pedidos de este reparto: su número o su descripción. Opcional.' },
      clientes: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Solo los pedidos de estos clientes. Opcional.' },
    },
    required: ['mostrar'],
  },
}];
