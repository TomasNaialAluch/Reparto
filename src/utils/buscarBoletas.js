// Buscar boletas por cliente o por monto, con el mismo campo.
// El monto se encuentra escrito como salga ("1210500", "1.210.500", "$1.210.500,00") y también por una parte ("1.210" o "2105").
import { normalizarNombre } from './nombres';

/** Si el texto parece un monto, devuelve { enteros, centavos }: solo dígitos (centavos es '' si no los escribió). Si no, null. */
export const leerMontoBuscado = (texto) => {
  const t = String(texto ?? '').replace(/[$\s]/g, '');
  if (!t || !/^[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
  // La coma es el decimal (es-AR): "1.210.500,00". Los puntos son miles.
  const i = t.lastIndexOf(',');
  const enteros = (i === -1 ? t : t.slice(0, i)).replace(/\D/g, '');
  const centavos = i === -1 ? '' : t.slice(i + 1).replace(/\D/g, '');
  return enteros || centavos ? { enteros, centavos } : null;
};

const montoCoincide = (total, buscado) => {
  const n = Number(total);
  if (!Number.isFinite(n)) return false;
  const [ent, cent = '00'] = n.toFixed(2).split('.');
  if (!buscado.centavos) return ent.includes(buscado.enteros) || (ent + cent).includes(buscado.enteros);
  // con centavos escritos: tiene que terminar igual ("1.210.500,50" → 1210500 y 50)
  return ent.includes(buscado.enteros) && cent.startsWith(buscado.centavos);
};

/** ¿La boleta coincide con lo escrito? Vacío coincide con todo. Por nombre del cliente o por monto. */
export const coincideBoleta = (boleta, texto) => {
  const q = String(texto ?? '').trim();
  if (!q) return true;
  if (normalizarNombre(boleta?.clienteNombre).includes(normalizarNombre(q))) return true;
  const monto = leerMontoBuscado(q);
  return monto ? montoCoincide(boleta?.total, monto) : false;
};
