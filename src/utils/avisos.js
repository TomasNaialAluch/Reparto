// Avisos de lo que entra por los bots. No toca Firebase, así se prueba solo.
// Un aviso es un pedido de la colección `pedidos` mirado desde "¿ya lo vio alguien?":
//   nueva    → nadie lo vio desde la última vez que el bot escribió en él
//   vista    → alguien lo vio, pero sigue sin resolver
//   resuelta → estado "entregado" (lo mismo que "Marcar resuelto")
import { ORIGENES_CHAT, leerPedidoWeb } from './pedidosWeb.js';

/** Milisegundos de un Timestamp de Firestore, una fecha ISO o nada. */
export const aMillis = (valor) => {
  if (!valor) return 0;
  if (typeof valor.toMillis === 'function') return valor.toMillis();
  const n = Date.parse(valor);
  return Number.isNaN(n) ? 0 : n;
};

export const aAviso = (pedido) => {
  const { tipo, motivo, renglones, nombre, telefono } = leerPedidoWeb(pedido);
  // `novedadBot` lo pone el bot cada vez que escribe; los anteriores solo tienen `creada`.
  const momento = aMillis(pedido.novedadBot) || aMillis(pedido.creada);
  const estado = pedido.estado === 'entregado' ? 'resuelta'
    : pedido.vistoEn && aMillis(pedido.vistoEn) >= momento ? 'vista' : 'nueva';
  return { id: pedido.id, tipo, motivo, renglones, nombre, telefono, momento, estado };
};

/** Sin resolver: primero lo nuevo, y adentro de cada grupo lo más reciente. */
// Los resueltos se muestran de los últimos días; lo abierto se ve siempre, sea del día que sea.
export const DIAS_RECIENTES = 30;

export const pendientesDe = (pedidos) => pedidos
  .map(aAviso)
  .filter((a) => a.estado !== 'resuelta')
  .sort((a, b) => (a.estado === b.estado ? b.momento - a.momento : a.estado === 'nueva' ? -1 : 1));

/**
 * Cuáles hay que anunciar ahora: las nuevas que no se anunciaron con ese mismo momento.
 * Devuelve { frescos, anunciados } (el mapa actualizado).
 */
export const porAnunciar = (avisos, anunciados) => {
  const siguiente = new Map(anunciados);
  const frescos = avisos.filter((a) => a.estado === 'nueva' && a.momento > (anunciados.get(a.id) ?? -1));
  frescos.forEach((a) => siguiente.set(a.id, a.momento));
  return { frescos, anunciados: siguiente };
};

export const haceCuanto = (momento, ahora = Date.now()) => {
  if (!momento) return '';
  const min = Math.floor(Math.max(0, ahora - momento) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const horas = Math.floor(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'ayer' : `hace ${dias} días`;
};

/**
 * Pedido del bot que todavía no chequeó nadie: no se mezcla con los anotados en persona.
 * Si el bot vuelve a escribir en uno ya confirmado, vuelve a quedar por confirmar.
 */
export const porConfirmar = (pedido) => {
  if (!ORIGENES_CHAT.includes(pedido.origen) || pedido.estado !== 'pendiente') return false;
  const momento = aMillis(pedido.novedadBot) || aMillis(pedido.creada);
  return !(pedido.confirmadoEn && aMillis(pedido.confirmadoEn) >= momento);
};
