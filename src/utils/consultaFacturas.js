// Qué le pedimos a la base para ver las facturas: SIEMPRE de a páginas, nunca todas juntas.
// Cada modo es una sola consulta a Firestore (orden y filtro los hace la base, no el navegador).
export const TAMANO_PAGINA = 50;

/** Mes actual como 'AAAA-MM' (hora local). */
export const mesActual = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const MODOS = {
  mes: 'Un mes (por defecto, el actual)',
  todas: 'Todas, de la más nueva a la más vieja',
  numero: 'Por número de comprobante',
  cliente: 'Por cliente',
  fechas: 'Entre fechas',
  anuladas: 'Solo anuladas',
};

/**
 * Devuelve { donde: [[campo, operador, valor]], orden: [campo, 'desc'] } o { falta: 'texto' } si todavía
 * no se completó el filtro (no se consulta hasta entonces).
 * Índices que pide Firestore (se crean una vez): cliente → (clienteId ↑, numero ↓).
 * Los demás modos usan un solo campo y no necesitan índice.
 */
export const especificacion = ({ modo = 'mes', clienteId = '', desde = '', hasta = '', numero = '', mes = '' } = {}) => {
  if (modo === 'mes') {
    if (!/^\d{4}-\d{2}$/.test(mes)) return { falta: 'Elegí el mes.' };
    return { donde: [['fecha', '>=', `${mes}-01`], ['fecha', '<=', `${mes}-32`]], orden: ['fecha', 'desc'] };
  }
  if (modo === 'numero') {
    const n = parseInt(String(numero).replace(/\D/g, ''), 10);
    if (!n) return { falta: 'Escribí el número de comprobante.' };
    return { donde: [['numero', '==', n]], orden: ['numero', 'desc'] };
  }
  if (modo === 'cliente') {
    if (!clienteId) return { falta: 'Elegí un cliente.' };
    return { donde: [['clienteId', '==', clienteId]], orden: ['numero', 'desc'] };
  }
  if (modo === 'fechas') {
    if (!desde && !hasta) return { falta: 'Elegí al menos una fecha.' };
    const donde = [];
    if (desde) donde.push(['fecha', '>=', desde]);
    if (hasta) donde.push(['fecha', '<=', hasta]);
    return { donde, orden: ['fecha', 'desc'] };
  }
  if (modo === 'anuladas') return { donde: [['anulada.numero', '>', 0]], orden: ['anulada.numero', 'desc'] };
  return { donde: [], orden: ['numero', 'desc'] };
};
