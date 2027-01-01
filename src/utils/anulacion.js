// Anular una factura emitida = nota de crédito. La factura NO se borra ni se edita: queda marcada como anulada
// y sus boletas de venta vuelven a poder facturarse. Todo queda en el registro de actividad.

export const ACCIONES = {
  boleta_creada: 'Boleta de venta creada',
  boleta_editada: 'Boleta de venta editada',
  boleta_venta_corregida: 'Vendedor o canal corregido',
  boleta_anulada: 'Boleta de venta anulada',
  boleta_borrada: 'Boleta de venta borrada',
  factura_emitida: 'Factura emitida',
  factura_anulada: 'Factura anulada (nota de crédito)',
  productos_cargados: 'Productos cargados',
};

export const estaAnulada = (factura) => !!factura?.anulada;

/** Por qué no se puede anular (texto simple) o '' si se puede. */
export const motivoNoAnulable = (factura) => {
  if (!factura) return 'No hay factura.';
  if (estaAnulada(factura)) return 'Esta factura ya fue anulada.';
  return '';
};

/** Motivo escrito por la persona: obligatorio y con algo de contenido. */
export const errorMotivo = (motivo) => (String(motivo || '').trim().length >= 5 ? '' : 'Escribí el motivo de la anulación (al menos 5 letras).');

/** De las boletas, las que quedaron atadas a ESTA factura (y por lo tanto vuelven a quedar libres). */
export const boletasALiberar = (boletas = [], facturaId) => boletas.filter((b) => b?.factura?.id === facturaId);

/** Una línea del registro de actividad. */
export const entradaActividad = ({ accion, usuario, detalle = '', refId = null, cuando = new Date() }) => ({
  accion, usuario: String(usuario || 'sin identificar'), detalle, refId, fecha: cuando.toISOString(),
});

export const textoAccion = (accion) => ACCIONES[accion] || accion;
