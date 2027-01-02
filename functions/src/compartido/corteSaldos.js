// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// "Arrancar de cero": desde qué día cuentan los saldos. Lo anterior queda guardado para consultar, pero no suma.
// La fecha vive en `config/arranque` ({ desde: 'AAAA-MM-DD' }). Sin fecha, todo cuenta como siempre.
const TRES_HORAS = 3 * 3600_000; // Argentina no cambia de hora

/** Día 'AAAA-MM-DD' (hora de Argentina) de un texto, una fecha ISO o una fecha de la base. Sin dato, ''. */
export const diaDe = (v) => {
  if (!v) return '';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const ms = v.toDate ? v.toDate().getTime() : v instanceof Date ? v.getTime() : Date.parse(v);
  return Number.isNaN(ms) ? '' : new Date(ms - TRES_HORAS).toISOString().slice(0, 10);
};

/** ¿Cuenta para el saldo? Lo que no tiene fecha se toma como viejo. */
export const cuentaDesde = (fecha, desde) => !desde || diaDe(fecha) >= desde;

/** Las vinculaciones de saldo a favor que siguen valiendo. */
export const vinculacionesVigentes = (vinculaciones = [], desde) =>
  (desde ? vinculaciones.filter((v) => cuentaDesde(v.fechaSaldoCliente || v.fechaCreacion, desde)) : vinculaciones);
