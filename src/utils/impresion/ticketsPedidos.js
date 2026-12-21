// Qué dice cada ticket de Pedidos (sin pantalla ni impresora): el ticket de un pedido para que el operario lo arme
// y el ticket con el total de mercadería para preparar. Cada ticket es una lista de líneas simples que después
// se dibujan en papel térmico (ver htmlTicket.js). Así el mismo contenido sirve para otra impresora o para el bot.
import { textoCantidades } from '../totalesPorCorte';

const textoDe = (r) => String(typeof r === 'string' ? r : r?.texto || '').trim();
const ORIGEN = { whatsapp: 'WhatsApp', web: 'Web', manual: 'A mano' };

/** "2026-12-21" → "lun 21/12" */
export const fechaTicket = (f) => {
  const d = new Date(`${f}T12:00:00`);
  const dia = d.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
  return `${dia} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const hora = (ahora) => ahora.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

/**
 * Líneas: { tipo: 'titulo' | 'grande' | 'texto' | 'chico' | 'item' | 'fila' | 'linea' | 'firma', texto, der }
 *   item: renglón para tildar (☐); fila: texto a la izquierda y `der` a la derecha.
 */
export const ticketDePedido = (pedido, { fecha, numero = null, de = null, ahora = new Date() } = {}) => {
  const renglones = (pedido.renglones || []).map(textoDe).filter((t) => t && !t.startsWith('⚠'));
  const revisar = (pedido.renglones || []).map(textoDe).filter((t) => t.startsWith('⚠'));
  return [
    { tipo: 'titulo', texto: 'PEDIDO PARA ARMAR' },
    { tipo: 'fila', texto: fechaTicket(fecha), der: numero && de ? `${numero} de ${de}` : '' },
    { tipo: 'linea' },
    { tipo: 'grande', texto: String(pedido.cliente || 'Sin nombre').split(' · ')[0] },
    { tipo: 'chico', texto: `Entró por ${ORIGEN[pedido.origen] || pedido.origen || '—'}` },
    { tipo: 'linea' },
    ...(renglones.length ? renglones.map((t) => ({ tipo: 'item', texto: t })) : [{ tipo: 'texto', texto: '(sin renglones)' }]),
    ...(pedido.notas ? [{ tipo: 'linea' }, { tipo: 'chico', texto: `Nota: ${pedido.notas}` }] : []),
    ...(revisar.length ? [{ tipo: 'linea' }, { tipo: 'chico', texto: 'REVISAR CON ADMINISTRACIÓN:' }, ...revisar.map((t) => ({ tipo: 'chico', texto: t.replace(/^⚠\s*/, '') }))] : []),
    { tipo: 'linea' },
    { tipo: 'firma', texto: 'Armó' },
    { tipo: 'firma', texto: 'Pesó / controló' },
    { tipo: 'chico', texto: `Impreso ${fechaTicket(fecha)} ${hora(ahora)}` },
  ];
};

/** Ticket con el total de mercadería para preparar (lo que falta entregar). */
export const ticketTotales = (fecha, { cortes = [], sinReconocer = [] } = {}, { pedidos = 0, ahora = new Date() } = {}) => {
  const kg = cortes.reduce((s, c) => s + (c.cantidades.kg || 0), 0);
  return [
    { tipo: 'titulo', texto: 'PARA PREPARAR' },
    { tipo: 'fila', texto: fechaTicket(fecha), der: `${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'}` },
    { tipo: 'linea' },
    ...(cortes.length
      ? cortes.map((c) => ({ tipo: 'fila', texto: c.corte, der: textoCantidades(c.cantidades), sub: `${c.pedidos.length} ${c.pedidos.length === 1 ? 'pedido' : 'pedidos'}` }))
      : [{ tipo: 'texto', texto: 'Nada para preparar.' }]),
    ...(kg ? [{ tipo: 'linea' }, { tipo: 'fila', texto: 'TOTAL KILOS', der: textoCantidades({ kg }), fuerte: true }] : []),
    ...(sinReconocer.length ? [
      { tipo: 'linea' },
      { tipo: 'chico', texto: 'SIN RECONOCER (revisar a mano):' },
      ...sinReconocer.map((s) => ({ tipo: 'chico', texto: `- ${s.texto}` })),
    ] : []),
    { tipo: 'linea' },
    { tipo: 'chico', texto: `Impreso ${fechaTicket(fecha)} ${hora(ahora)}` },
  ];
};
