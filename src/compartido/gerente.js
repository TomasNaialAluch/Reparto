// Para el asistente de los gerentes en el celular: las mismas tarjetas, el mismo árbol y las mismas acciones que en la compu.
// Ver sesion.js.
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
/** Le habla al asistente del servidor. Devuelve { texto, acciones }. */
export const preguntar = async (datos) => (await chatAsistente(datos)).data;

export { default as TarjetaAccionApp } from '../components/asistente/TarjetaAccionApp';
export { TextoRico } from '../components/asistente/cajas';
export { soltarReemplazadas } from '../components/asistente/vistaArbol';
export { leerUno } from '../acciones/lecturas';
export { consultarChat, mandarAlChat } from '../acciones/equipo';
export { imprimirComprobante } from '../components/facturacion/boletas/imprimirComprobante';
export { datosComprobante, pesos } from '../utils/comprobanteNoFiscal';
export { fuentesComprobanteCss } from '../utils/impresion/fuentesComprobante';
export { htmlComprobanteMail, MEDIDAS } from '../utils/impresion/htmlComprobanteColor';
export { descargarPdf, nombreDeArchivo } from '../utils/impresion/descargarComprobante';
export { default as logoBlanco } from '../assets/facturacion/logo-trinidad-blanco.png?url';
