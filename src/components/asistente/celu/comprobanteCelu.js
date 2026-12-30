// Lógica sin pantalla de "¿Qué hacemos con el comprobante?": qué boleta es y por dónde se puede mandar.
import { telefonosConNombre, normalizarTelefonoAR } from '../../../utils/whatsapp';

/**
 * Id de la boleta propia sobre la que se puede armar el comprobante, a partir de una acción ya ejecutada del asistente.
 * Devuelve null si no hay una sola boleta (por ejemplo, una factura de varias boletas o una fila de Mi Reparto).
 */
export const boletaIdDeAccion = (accion) => {
  if (!accion || accion.tipo !== 'app' || accion.estado !== 'ejecutada') return null;
  if (accion.kind === 'boleta_nueva') return accion.resultado?.boletaId || null;
  if (accion.kind === 'factura') {
    const ids = accion.datos?.boletaIds || [];
    return ids.length === 1 && !String(ids[0]).startsWith('reparto_') ? ids[0] : null;
  }
  return null;
};

/** Suma lo dictado a lo que ya estaba escrito (por ejemplo, un atajo), con un solo espacio en el medio. */
export const sumarDictado = (escrito, dictado) => [String(escrito || '').trim(), String(dictado || '').trim()].filter(Boolean).join(' ');

/** Teléfonos (sin repetir, ya normalizados) y mail con los que se puede mandar el comprobante. */
export const opcionesDeEnvio = (ficha, telefonoDelPedido = '') => {
  const lista = [
    ...(telefonoDelPedido ? [{ numero: telefonoDelPedido, nombre: 'del pedido' }] : []),
    ...telefonosConNombre(ficha),
  ].map((t) => ({ ...t, normal: normalizarTelefonoAR(t.numero) })).filter((t) => t.normal);
  const vistos = new Set();
  const telefonos = lista.filter((t) => !vistos.has(t.normal) && vistos.add(t.normal));
  const mail = String(ficha?.fiscal?.email || ficha?.contacto?.email || '').trim();
  return { telefonos, mail: /^\S+@\S+\.\S+$/.test(mail) ? mail : '' };
};

/** Enlace para abrir el correo del celular con el asunto y el texto armados (el PDF se adjunta a mano). */
export const enlaceMail = ({ mail, cliente, fecha }) => {
  const asunto = `Comprobante de venta ${fecha}`.trim();
  const cuerpo = `Hola ${cliente}, te mando el comprobante de venta del ${fecha}. Está adjunto en PDF. ¡Gracias!`;
  return `mailto:${mail}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
};
