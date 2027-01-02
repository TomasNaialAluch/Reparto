// Cloud Functions de Mi Reparto.
// Bot de Pedidos: diseño en README-PEDIDOS-BACKEND.md. Asistente de IA: ver functions/README.md.
export { chatWeb } from './src/chatWeb.js';
// WhatsApp: descomentar cuando estén cargados sus tres secretos (ver src/webhookWhatsApp.js).
// Mientras falten, exportarlo frena cualquier publicación de funciones.
export { webhookWhatsApp } from './src/webhookWhatsApp.js';
export { chatAsistente, interpretarAudio, confirmarAccion, consumoAsistente } from './src/asistente.js';
// Clientes fijos: escribe antes de cada reparto. Arranca apagado (Pedidos > Clientes fijos).
export { enviarClientesFijos } from './src/enviarFijos.js';
// Estado real del número del bot en Meta, para el indicador de la página Pedidos.
export { estadoWhatsApp } from './src/estadoWhatsApp.js';
// Manda por WhatsApp la imagen del comprobante de una boleta (con confirmación en la página).
export { enviarBoleta } from './src/enviarBoleta.js';
// Lo que cobra el chofer pasa solo a la lista de Mi Reparto.
export { cobrosALista } from './src/cobrosChofer.js';
// Equipo sin Google: crear personas, cambiar la clave y bloquearlas (solo un gerente).
export { equipoCrear, equipoActualizar } from './src/equipo.js';
// Los nombres de los clientes, sin nada más, para la venta que carga el operario.
export { operarioClientes } from './src/operario.js';
// Aparatos del equipo: anotar cada ingreso, avisar por mail cuando es nuevo, y verlos o cerrarlos (solo un gerente).
// Necesita el secreto CORREO_SMTP (ver README-APARATOS.md).
export { aparatoRegistrar, equipoAparatos, equipoCerrarAparato } from './src/aparatos.js';
// Cuentas de clientes de la página de La Trinidad: registro, chat con datos propios, pedidos y comprobantes,
// y la vinculación a la ficha que hace un gerente.
export {
  clienteRegistrar, clienteMiCuenta, clienteChat, clientePedidos, clienteSeguimiento, clienteComprobantes, clienteComprobante,
  clienteCuentasListar, clienteCuentaSugerencias, clienteCuentaActualizar, clienteCuentasAjustes, comprobanteAlChat,
} from './src/cuentasClientes.js';
// Segunda pantalla: clima y noticias del día para el modo publicidad.
export { publicidadDelDia } from './src/publicidad.js';
// Inicio de Mi Reparto: titulares de carne, mercado y política.
export { noticiasInicio } from './src/noticiasInicio.js';
