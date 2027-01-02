// Para el asistente de los gerentes en el celular: las mismas tarjetas, el mismo árbol y las mismas acciones que en la compu.
// Ver sesion.js.
export { interpretar, preguntar } from '../acciones/asistente';
// Notas de audio: `useNotaDeVoz({ interpretar, alTexto })` graba en Android y iPhone, y <NotaDeVoz nota grande /> lo muestra.
export { default as useNotaDeVoz } from '../components/asistente/voz/useNotaDeVoz';
export { default as NotaDeVoz, IconMic } from '../components/asistente/voz/NotaDeVoz';
export { default as TarjetaAccionApp } from '../components/asistente/TarjetaAccionApp';
export { TextoRico } from '../components/asistente/cajas';
export { soltarReemplazadas } from '../components/asistente/vistaArbol';
export { leerUno } from '../acciones/lecturas';
export { actualizarPersona, cerrarAparato, consultarChat, crearPersona, listarAparatos, mandarAlChat } from '../acciones/equipo';
export { leerTodos } from '../acciones/lecturas';
export { esteAparato } from '../acciones/aparato';
export { default as FormPersona } from '../components/equipo/FormPersona';
export { desdeFicha, horarioDe, nombreTrabajo, textoHorario } from '../components/equipo/persona';
export { default as TarjetaMuestra } from '../components/asistente/TarjetaMuestra';
export { direccionEquipo, direccionMiReparto } from '../utils/direccionEquipo';
export { usuarioVisible } from '../utils/usuarioEquipo';
export { imprimirComprobante } from '../components/facturacion/boletas/imprimirComprobante';
export { datosComprobante, pesos } from '../utils/comprobanteNoFiscal';
export { fuentesComprobanteCss } from '../utils/impresion/fuentesComprobante';
export { htmlComprobanteMail, MEDIDAS } from '../utils/impresion/htmlComprobanteColor';
export { descargarPdf, nombreDeArchivo } from '../utils/impresion/descargarComprobante';
export { default as logoBlanco } from '../assets/facturacion/logo-trinidad-blanco.png?url';
export { textoParaHistorial } from '../components/asistente/textoRespuesta';
// Las respuestas que se tocan (grilla de pedidos, kilos, pedidos dictados juntos): los datos en vivo y lo que se guarda.
export { despertar, preguntarEnVivo } from '../acciones/asistente';
export { asignarPedidosAReparto, agregarRenglon, guardarPedidosJuntos, pesarRenglon, pesarRenglones } from '../acciones/pedidos';
export { cambiarPantalla, estaAbierta as pantallaAbierta } from '../acciones/pantalla';
export { usePedidos } from '../hooks/usePedidos';
export { useRepartosPedidos } from '../hooks/useRepartosPedidos';
export { avance, etapaDe, kgDe, renglonesDe } from '../utils/avancePedido';
export { kgPedidos } from '../utils/pantallaPlanta';
export { nombreReparto, proximoNumero } from '../utils/repartosPedidos';
export { porConfirmar } from '../utils/avisos';
export { leerKg, pareceRaro } from '../utils/stockReal';
export { filtrarPorTexto } from '../utils/paginar';
export { getLocalDateString } from '../utils/date';
export { sumarDias } from '../utils/pesadas';
