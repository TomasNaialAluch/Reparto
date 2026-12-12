// "Para cobrar" y "Para pagar" de la Hoja del día. Son renglones de la agenda que empiezan con
// "cobrar" o "pagar": no hay colección nueva y tachar uno no toca la deuda.
import { normalizarNombre } from './nombres';

const PATRON = { cobrar: /^cobrar(?:\s+a)?\s+(.+)$/i, pagar: /^pagar(?:\s+a)?\s+(.+)$/i };

export const esDeCuentas = (tarea) => PATRON.cobrar.test(tarea.texto || '') || PATRON.pagar.test(tarea.texto || '');

/**
 * { nombre, monto } de un renglón, o null si no es de esa lista. `conocidos` son nombres ya
 * cargados: si el texto entero es uno de ellos, un número al final es parte del nombre.
 */
export const leerCuenta = (texto, tipo, conocidos = new Set()) => {
  const m = String(texto || '').trim().match(PATRON[tipo]);
  if (!m) return null;
  const resto = m[1].trim();
  if (conocidos.has(normalizarNombre(resto))) return { nombre: resto, monto: null };
  const conMonto = resto.match(/^(.+?)\s+(?:\$\s*(\d[\d.]*)|(\d{1,3}(?:\.\d{3})+|\d{4,}))(?:,\d{1,2})?$/);
  if (!conMonto) return { nombre: resto, monto: null };
  return { nombre: conMonto[1].trim(), monto: Number((conMonto[2] || conMonto[3]).replace(/\./g, '')) };
};
