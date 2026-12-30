// Lógica sin pantalla de "¿Qué hacemos con el comprobante?": qué boleta es y por dónde se puede mandar.

const PAGINA_CUENTA = 'https://frigorificolatrinidad.com.ar/cuenta';

/**
 * Id de la boleta propia sobre la que se puede armar el comprobante, a partir de una acción ya ejecutada del asistente.
 * Devuelve null si no hay una sola boleta (por ejemplo, una factura de varias boletas o una fila de Mi Reparto).
 */
export const boletaIdDeAccion = (accion) => {
  if (!accion || accion.tipo !== 'app' || accion.estado !== 'ejecutada') return null;
  // Una acción general que dejó una boleta (pasar un pedido a boleta, corregirla, cargarle los kilos). Si ya era mandarla, no se ofrece de nuevo.
  if (accion.kind === 'arbol') return (accion.accion !== 'boleta_al_chat' && accion.resultado?.boletaId) || null;
  if (accion.kind === 'boleta_nueva') return accion.resultado?.boletaId || null;
  if (accion.kind === 'factura') {
    const ids = accion.datos?.boletaIds || [];
    return ids.length === 1 && !String(ids[0]).startsWith('reparto_') ? ids[0] : null;
  }
  return null;
};

/** Suma lo dictado a lo que ya estaba escrito (por ejemplo, un atajo), con un solo espacio en el medio. */
export const sumarDictado = (escrito, dictado) => [String(escrito || '').trim(), String(dictado || '').trim()].filter(Boolean).join(' ');

/** Mail de la ficha, o '' si no hay o está mal escrito. */
export const mailDeFicha = (ficha) => {
  const mail = String(ficha?.fiscal?.email || ficha?.contacto?.email || '').trim();
  return /^\S+@\S+\.\S+$/.test(mail) ? mail : '';
};

/** "Julio" o "Julio y 2 más": quién recibió el comprobante. */
export const destinoDelChat = (cuentas) => `${cuentas[0]?.nombre || 'el cliente'}${cuentas.length > 1 ? ` y ${cuentas.length - 1} más` : ''}`;

/** Texto para invitar a un cliente sin cuenta. El link va al final. */
export const invitacion = (cliente) => `Hola ${cliente}, ahora podés ver tus comprobantes y hacer pedidos en la página de La Trinidad. Creá tu cuenta acá: ${PAGINA_CUENTA}`;

/** Link que abre el WhatsApp de quien manda, con el mensaje escrito (lo manda la persona). '' si no hay número. */
export const enlaceWhatsApp = (w) => {
  const numero = String(w?.numero || '').replace(/\D/g, '');
  return numero.length >= 8 ? `https://wa.me/${numero}?text=${encodeURIComponent(w.texto || '')}` : '';
};

/** Qué decir si falla la consulta o el envío al chat. */
export const errorDelChat = (e) => {
  const code = String(e?.code || '');
  // Si la función no está publicada, Firebase contesta con el código pelado; los errores nuestros traen una frase.
  if (/^(not[-_ ]found|internal)$/i.test(String(e?.message || '')) || (!e?.message && code.endsWith('not-found'))) return 'El envío al chat de La Trinidad todavía no está disponible. Podés imprimirlo o mandarlo por mail.';
  if (code.endsWith('permission-denied')) return 'Tu usuario no puede mandar comprobantes.';
  if (code.endsWith('unavailable') || code.endsWith('deadline-exceeded')) return 'Se cortó la conexión. Tocá de nuevo el chat para ver si llegó a mandarse.';
  return e?.message || 'No se pudo mandar. Probá de nuevo.';
};

/** Enlace para abrir el correo del celular con el asunto y el texto armados (el PDF se adjunta a mano). */
export const enlaceMail = ({ mail, cliente, fecha }) => {
  const asunto = `Comprobante de venta ${fecha}`.trim();
  const cuerpo = `Hola ${cliente}, te mando el comprobante de venta del ${fecha}. Está adjunto en PDF. ¡Gracias!`;
  return `mailto:${mail}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
};
