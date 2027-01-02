// Lo que fue pasando en el reparto, para el gerente: una línea por cliente con lo último que se supo. Lógica pura.
import { NOMBRE_MEDIO, aCobrarDe, cobradoDe, estadoEntrega, faltaCobrar } from './entregas';
import { formatCurrency } from './money';

const nombreCliente = (c) => String(c || '').split(' · ')[0];
const ms = (iso) => Date.parse(iso) || 0;

const pago = (p) => {
  const medios = Object.keys(NOMBRE_MEDIO).filter((m) => cobradoDe(p, m) > 0).map((m) => NOMBRE_MEDIO[m].toLowerCase()).join(' y ');
  if (cobradoDe(p) > 0) return faltaCobrar(p) > 0 ? `Pagó ${formatCurrency(cobradoDe(p))} (${medios}). Saldo a cobrar: ${formatCurrency(faltaCobrar(p))}` : `Pagó ${formatCurrency(cobradoDe(p))} (${medios})`;
  return aCobrarDe(p) > 0 ? `No pagó. Saldo a cobrar: ${formatCurrency(aCobrarDe(p))}` : '';
};

/** { id, cliente, texto, detalle, tipo: 'camino' | 'bien' | 'falta', momento (ms) } o null si todavía no pasó nada. */
export const novedadDe = (p) => {
  const cliente = nombreCliente(p.cliente);
  const estado = estadoEntrega(p);
  const momento = (...horas) => Math.max(0, ...horas.map(ms));
  if (estado === 'entregado') {
    const debe = faltaCobrar(p) > 0;
    return { id: p.id, cliente, texto: 'Entregado', detalle: pago(p), tipo: debe ? 'falta' : 'bien', momento: momento(p.entrega.hora, ...(p.cobros || []).map((c) => c.hora)) };
  }
  if (estado === 'no-entregado') return { id: p.id, cliente, texto: 'No se pudo entregar', detalle: p.entrega.nota || '', tipo: 'falta', momento: momento(p.entrega.hora) };
  const v = p.visita || {};
  const [texto, hora] = v.descargo ? ['Ya descargó', v.descargo] : v.llego ? ['Llegó', v.llego] : v.cerca ? ['Está llegando', v.cerca] : [];
  return texto ? { id: p.id, cliente, texto, detalle: '', tipo: 'camino', momento: momento(hora) } : null;
};

/** De lo más nuevo a lo más viejo. */
export const novedadesDeReparto = (pedidos = []) => pedidos.filter((p) => p.repartoId).map(novedadDe).filter(Boolean).sort((a, b) => b.momento - a.momento);
