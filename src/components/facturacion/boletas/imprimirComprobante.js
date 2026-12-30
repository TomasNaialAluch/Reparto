// Imprime el comprobante no fiscal de una boleta (media hoja, blanco y negro).
import logoBlanco from '../../../assets/facturacion/logo-trinidad-blanco.png?url';
import { datosComprobante } from '../../../utils/comprobanteNoFiscal';
import { htmlComprobanteImpreso } from '../../../utils/impresion/htmlComprobante';
import { fuentesComprobanteCss } from '../../../utils/impresion/fuentesComprobante';
import { imprimirHtml } from '../../../utils/impresion/imprimir';

/** `ficha` (opcional): la ficha del cliente, para la dirección. `saldo`: solo si hay un saldo confiable. */
export const imprimirComprobante = (boleta, { ficha = null, saldo = null } = {}) => {
  const datos = datosComprobante(boleta, { saldo, direccionCliente: ficha?.domicilioFiscal || ficha?.fiscal?.domicilioFiscal || '' });
  const logo = new URL(logoBlanco, window.location.href).href;
  return imprimirHtml(htmlComprobanteImpreso(datos, { logo, fuentesCss: fuentesComprobanteCss() }));
};
