// Lo que el asistente muestra o imprime, sin guardar nada: lee lo justo cuando se toca el botón.
import { getDownloadURL, ref } from 'firebase/storage';
import { auth, storage } from '../../firebase/config';
import { leerDonde, leerTodos, leerUno } from '../../acciones/lecturas';
import { getConfiguracionesUsuario } from '../../acciones/semana';
import pieFactura from '../../assets/facturacion/pie-factura.png?url';
import { GANANCIA_KG } from '../../utils/balance';
import { HOJAS, htmlHoja } from '../../utils/impresion/hojas';
import { htmlDeTickets } from '../../utils/impresion/htmlTicket';
import { anchoGuardado, imprimirHtml } from '../../utils/impresion/imprimir';
import { ticketDePedido, ticketTotales } from '../../utils/impresion/ticketsPedidos';
import { totalesPorCorte } from '../../utils/totalesPorCorte';
import { imprimirComprobantes } from '../pedidos/dia/accionesReparto';

const DE_DONDE = {
  mi_reparto_imprimir: ['repartos', 'lista'], tabla_imprimir: ['tablas_precios', 'tabla'], saldo_imprimir: ['clientBalances', 'saldo'],
  transferencia_imprimir: ['TransferenciasClientes', 'cuenta'], cotizacion_imprimir: ['listasPrecios', 'lista'], factura_imprimir: ['facturacion_facturas', 'factura'],
};
const YA_NO = 'Ya no está. Puede que lo hayan borrado.';

const imprimirPedidos = async ({ fecha, que, reparto }) => {
  const pedidos = (await leerDonde('pedidos', 'fecha', fecha)).filter((p) => !reparto || p.repartoId === reparto.id).sort((a, b) => String(a.creada || '').localeCompare(String(b.creada || '')));
  if (!pedidos.length) throw new Error('No hay pedidos para imprimir.');
  const ancho = anchoGuardado();
  if (que === 'comprobantes') {
    if (!pedidos.some((p) => p.boletaId)) throw new Error('Esos pedidos todavía no tienen boleta.');
    const fichas = new Map(await Promise.all([...new Set(pedidos.map((p) => p.clienteId).filter(Boolean))].map(async (id) => [id, await leerUno('contactos', id)])));
    await imprimirComprobantes({ pedidos, fichaDe: (p) => fichas.get(p?.clienteId) });
  } else if (que === 'total para preparar') {
    await imprimirHtml(htmlDeTickets([ticketTotales(fecha, totalesPorCorte(pedidos, await leerTodos('cortes')), { pedidos: pedidos.length })], { ancho, titulo: `Para preparar ${fecha}` }));
  } else {
    await imprimirHtml(htmlDeTickets(pedidos.map((p, i) => ticketDePedido(p, { fecha, numero: i + 1, de: pedidos.length })), { ancho, titulo: `Pedidos para armar ${fecha}` }));
  }
};

const semanaPara = async (accion) => {
  const [s] = (await leerDonde('gestion_semanal', 'cerrada', false)).sort((a, b) => String(b.fechaInicio).localeCompare(String(a.fechaInicio)));
  if (!s) throw new Error('No hay ninguna semana abierta.');
  if (accion !== 'balance_imprimir') return [s];
  const suya = await getConfiguracionesUsuario(auth.currentUser?.uid);
  return [s, { ganancia: { mercaderia: suya?.gananciaDefectoMercaderia || GANANCIA_KG.mercaderia, embutidos: suya?.gananciaDefectoEmbutidos || GANANCIA_KG.embutidos } }];
};

/** Abre el cuadro de imprimir con lo que pide la acción. Tira con un mensaje entendible si no hay qué imprimir. */
export const imprimirAccion = async (accion, datos) => {
  if (accion === 'pedidos_imprimir') { await imprimirPedidos(datos); return; }
  let args;
  if (DE_DONDE[accion]) {
    const [coleccion, campo] = DE_DONDE[accion];
    const d = await leerUno(coleccion, datos[campo]?.id);
    if (!d) throw new Error(YA_NO);
    args = [d];
  } else args = await semanaPara(accion);
  const hoja = HOJAS[accion](...args);
  await imprimirHtml(htmlHoja(hoja, { imagenPie: hoja.factura ? new URL(pieFactura, window.location.href).href : '' }));
};

/** La dirección para ver la foto o el PDF que mandó el cliente: { url, esPdf }. */
export const fotoDePago = async (id) => {
  const pago = await leerUno('pagos_recibidos', id);
  if (!pago) throw new Error(YA_NO);
  if (!pago.comprobante?.ruta) throw new Error('Ese pago no trajo foto del comprobante.');
  return { url: await getDownloadURL(ref(storage, pago.comprobante.ruta)), esPdf: /pdf/i.test(`${pago.comprobante.tipo || pago.comprobante.mime || ''} ${pago.comprobante.ruta}`) };
};
