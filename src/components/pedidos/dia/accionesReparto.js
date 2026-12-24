// Lo que hace "Facturar reparto": las boletas se crean con el comprobante no fiscal, la lista se arma en Mi Reparto
// (colección `repartos`, una tarjeta nueva: no toca lo que ya haya cargado) y todo se imprime junto.
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../../firebase/config';
import logoBlanco from '../../../assets/facturacion/logo-trinidad-blanco.png';
import { datosComprobante } from '../../../utils/comprobanteNoFiscal';
import { htmlComprobanteImpreso } from '../../../utils/impresion/htmlComprobante';
import { fuentesComprobanteCss } from '../../../utils/impresion/fuentesComprobante';
import { imprimirHtml } from '../../../utils/impresion/imprimir';
import { nombreReparto } from '../../../utils/repartosPedidos';

const nombreCliente = (c) => String(c || '').split(' · ')[0];

/** Filas de Mi Reparto a partir de los pedidos que ya tienen boleta. `fichaDe(pedido)` da la ficha del cliente (para la dirección). */
export const clientesDeLista = (pedidos, fichaDe) => pedidos.filter((p) => p.boletaId).map((p) => ({
  id: p.id, clientName: nombreCliente(p.cliente), billAmount: Number(p.boletaTotal) || 0,
  paymentStatus: 'pending', paymentAmount: 0,
  address: fichaDe?.(p)?.domicilioFiscal || fichaDe?.(p)?.fiscal?.domicilioFiscal || '', boletaId: p.boletaId, pedidoId: p.id,
}));

/** Guarda la lista como un reparto nuevo de Mi Reparto, con el mismo `addReparto` que usa esa pantalla. Devuelve su id. */
export const armarListaMiReparto = async ({ addReparto, reparto, fecha, clientes }) => {
  if (!clientes.length) throw new Error('No hay boletas para armar la lista');
  const total = clientes.reduce((s, c) => s + c.billAmount, 0);
  return addReparto({ date: fecha, clientes, total, cantidad: clientes.length, nombre: nombreReparto(reparto), origen: 'pedidos', repartoPedidosId: reparto.id });
};

/** Imprime todos los comprobantes juntos. La lista del reparto la imprime la pantalla que ya existe en Mi Reparto (PrintDocument). Devuelve las filas de esa lista. */
export const imprimirComprobantes = async ({ pedidos, fichaDe }) => {
  const conBoleta = pedidos.filter((p) => p.boletaId);
  const snaps = await Promise.all(conBoleta.map((p) => getDoc(doc(db, 'boletas_venta', p.boletaId))));
  const datos = snaps.filter((s) => s.exists()).map((s) => {
    const p = conBoleta.find((x) => x.boletaId === s.id);
    const ficha = fichaDe?.(p);
    return datosComprobante({ id: s.id, ...s.data() }, { direccionCliente: ficha?.domicilioFiscal || ficha?.fiscal?.domicilioFiscal || '' });
  });
  if (datos.length) {
    const logo = new URL(logoBlanco, window.location.href).href;
    await imprimirHtml(htmlComprobanteImpreso(datos, { logo, fuentesCss: fuentesComprobanteCss() }));
  }
  return clientesDeLista(conBoleta, fichaDe);
};

/** Vuelve a leer el pedido: si ya tiene boleta (otra ventana, otro clic), devuelve { boletaId, boletaTotal }; si no, null. Evita boletas repetidas. */
export const boletaYaCreada = async (pedidoId) => {
  const snap = await getDoc(doc(db, 'pedidos', pedidoId));
  const d = snap.exists() ? snap.data() : null;
  return d?.boletaId ? { boletaId: d.boletaId, total: Number(d.boletaTotal) || 0 } : null;
};
