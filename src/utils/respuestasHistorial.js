// Qué es una respuesta de cliente ya revisada (para el historial de Respuestas). No toca Firebase.
export const ORIGEN_HISTORIAL_MENSAJES = 'pedidos_mensajes';

/** Entró de un cliente y ya se pasó a pedido o se descartó. */
export const esRespuestaResuelta = (m) => m.direccion === 'entrante' && m.estado !== 'nuevo';
