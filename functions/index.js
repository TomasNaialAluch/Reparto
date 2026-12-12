// Cloud Functions de Mi Reparto.
// Bot de Pedidos: diseño en README-PEDIDOS-BACKEND.md. Asistente de IA: ver functions/README.md.
export { chatWeb } from './src/chatWeb.js';
// WhatsApp: descomentar cuando estén cargados sus tres secretos (ver src/webhookWhatsApp.js).
// Mientras falten, exportarlo frena cualquier publicación de funciones.
export { webhookWhatsApp } from './src/webhookWhatsApp.js';
export { chatAsistente, confirmarAccion, consumoAsistente } from './src/asistente.js';
// Clientes fijos: escribe antes de cada reparto. Arranca apagado (Pedidos > Clientes fijos).
export { enviarClientesFijos } from './src/enviarFijos.js';

// Portal de Noticias (no es parte del bot). Se publica solo con --only functions:portalNoticias.
export { portalNoticias } from './src/portalNoticias.js';
