// Carga de productos en bloque: se pega una lista (una por línea, o separada por coma/punto y coma),
// se ve una vista previa y recién después se guarda. No crea duplicados.
import { normalizarNombre } from './nombres.js';

/** Quita viñetas y numeración del principio: "1) Nalga", "- Nalga", "• Nalga", "12. Nalga". */
const limpiarLinea = (t) => String(t).replace(/^\s*(?:[-*•·–—]|\d+\s*[.)\-:])\s+/, '').replace(/\s+/g, ' ').trim();

/** Texto → lista de descripciones sin vacíos. Separa por línea, y si una línea trae ; o , también por eso. */
export const leerLista = (texto) => String(texto ?? '')
  .split(/\r?\n|;/)
  .flatMap((l) => (l.includes(',') && !/\d,\d/.test(l) ? l.split(',') : [l]))
  .map(limpiarLinea)
  .filter(Boolean);

/**
 * Cada renglón con su estado:
 *  'nuevo' → se va a crear · 'existe' → ya está cargado · 'repetido' → aparece dos veces en la lista pegada.
 */
export const vistaPrevia = (descripciones, existentes = []) => {
  const claveExistentes = new Map();
  existentes.forEach((p) => {
    claveExistentes.set(normalizarNombre(p.descripcion), p);
    (p.alias || []).forEach((a) => claveExistentes.set(normalizarNombre(a), p));
  });
  const vistas = new Set();
  return descripciones.map((descripcion) => {
    const clave = normalizarNombre(descripcion);
    const ex = claveExistentes.get(clave);
    if (ex) return { descripcion, estado: 'existe', codigo: ex.codigo, sinCodigo: ex.codigo == null };
    if (vistas.has(clave)) return { descripcion, estado: 'repetido' };
    vistas.add(clave);
    return { descripcion, estado: 'nuevo' };
  });
};

/** Los que ya existen en el catálogo pero todavía no tienen código de facturación. */
export const aVincular = (previa) => previa.filter((r) => r.estado === 'existe' && r.sinCodigo).map((r) => r.descripcion);

export const aCrear = (previa) => previa.filter((r) => r.estado === 'nuevo').map((r) => r.descripcion);
