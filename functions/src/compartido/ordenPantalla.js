// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Qué tiene que mostrar el monitor del negocio. La orden es un solo documento de la base (`pantallas/monitor`): la escribe
// el gerente desde el chat del asistente, esté donde esté, y el monitor la escucha. Lo comparten la página y el servidor.
//
//  planta      los pedidos o los repartos de un día. Guarda solo qué mirar: los pedidos los lee el monitor, siempre al día.
//  boleta      la de un cliente que está en el local. Lleva lo que se muestra, nada más (sin costos; sin saldo, salvo pedido).
//  publicidad  las animaciones para los clientes. Es lo que queda si no hay orden, si la orden es de otro día, después de
//              una boleta y al tocar el monitor: lo que ve un cliente nunca son los pedidos de otro.
//  apagada     en negro.

export const COLECCION_PANTALLAS = 'pantallas';
export const ID_MONITOR = 'monitor';
/** El monitor avisa cada minuto que está abierto, para poder decirle al gerente si nadie lo está viendo. */
export const ID_PRESENCIA = 'presencia';
export const LATIDO_MS = 60000;
const SIN_LATIDO_MS = 4 * LATIDO_MS;
/** Una boleta que llega tarde (el monitor estaba cerrado) no se muestra ni se lee: ese cliente ya no está. */
export const BOLETA_VENCE_MS = 5 * 60000;

export const MODOS = ['planta', 'publicidad', 'boleta', 'apagada'];
export const VISTAS_PLANTA = ['pedidos', 'repartos'];
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PEDIDOS = 30;

const nueva = (modo, mas = {}) => ({ id: `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, modo, enviadaEn: Date.now(), ...mas });

/** `pedidosIds`: solo esos pedidos. `repartoId`: solo los de ese reparto. */
export const ordenPlanta = ({ vista = 'pedidos', fecha, repartoId = null, pedidosIds = [] }) => {
  if (!VISTAS_PLANTA.includes(vista)) throw new Error('No sé mostrar eso en la pantalla.');
  if (!DIA.test(String(fecha || ''))) throw new Error('Falta el día.');
  const soloAlgunos = vista === 'pedidos';
  return nueva('planta', { vista, fecha, repartoId: soloAlgunos ? repartoId || null : null, pedidosIds: soloAlgunos ? pedidosIds.slice(0, MAX_PEDIDOS) : [] });
};
export const ordenPublicidad = () => nueva('publicidad');
export const ordenApagada = () => nueva('apagada');
/** `factura`: lo que sale de boletaParaPantalla(). `leer`: en voz alta, cliente, detalle y total. */
export const ordenBoleta = (factura, { leer = true } = {}) => nueva('boleta', { factura, leer: !!leer });

const PUBLICIDAD = { id: '', modo: 'publicidad', enviadaEn: 0 };

/** Lo guardado → lo que se muestra. Lo que no se entiende, o los pedidos de un día que ya pasó, es publicidad. */
export const ordenVigente = (guardada, hoy) => {
  const o = guardada && typeof guardada === 'object' ? guardada : {};
  if (!MODOS.includes(o.modo)) return PUBLICIDAD;
  if (o.modo === 'planta') {
    if (!VISTAS_PLANTA.includes(o.vista) || !DIA.test(String(o.fecha || '')) || o.fecha < hoy) return PUBLICIDAD;
    return { ...o, repartoId: o.repartoId || null, pedidosIds: Array.isArray(o.pedidosIds) ? o.pedidosIds : [] };
  }
  if (o.modo === 'boleta' && !Array.isArray(o.factura?.filas)) return PUBLICIDAD;
  return o;
};

export const boletaVencida = (orden, ahora = Date.now()) => orden.modo === 'boleta' && ahora - (Number(orden.enviadaEn) || 0) > BOLETA_VENCE_MS;

/** ¿Hay un monitor abierto? `presencia`: el documento que escribe el monitor ({ vistaEn }). */
export const monitorAbierto = (presencia, ahora = Date.now()) => {
  const v = presencia?.vistaEn;
  const ms = typeof v?.toMillis === 'function' ? v.toMillis() : v ? new Date(v).getTime() : 0;
  return ms > 0 && ahora - ms < SIN_LATIDO_MS;
};
