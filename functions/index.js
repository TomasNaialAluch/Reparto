// Cloud Functions de Mi Reparto.
// Bot de Pedidos: diseño en README-PEDIDOS-BACKEND.md. Asistente de IA: ver functions/README.md.
export { chatWeb } from './src/chatWeb.js';
// WhatsApp: descomentar cuando estén cargados sus tres secretos (ver src/webhookWhatsApp.js).
// Mientras falten, exportarlo frena cualquier publicación de funciones.
export { webhookWhatsApp } from './src/webhookWhatsApp.js';
export { chatAsistente, confirmarAccion, consumoAsistente } from './src/asistente.js';
// Clientes fijos: escribe antes de cada reparto. Arranca apagado (Pedidos > Clientes fijos).
export { enviarClientesFijos } from './src/enviarFijos.js';
// Estado real del número del bot en Meta, para el indicador de la página Pedidos.
export { estadoWhatsApp } from './src/estadoWhatsApp.js';
// Manda por WhatsApp la imagen del comprobante de una boleta (con confirmación en la página).
export { enviarBoleta } from './src/enviarBoleta.js';
// Equipo sin Google: crear personas, cambiar la clave y bloquearlas (solo un gerente).
export { equipoCrear, equipoActualizar } from './src/equipo.js';
