// Ordenar el catálogo: productos sin código de facturación. Cada uno o bien SE UNE a uno parecido que ya tiene
// código (queda archivado y su nombre pasa a ser alias del otro, así nada se pierde), o bien RECIBE un número nuevo.
import { normalizarNombre } from './nombres.js';

const PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'con', 'sin', 'y', 'x']);
const palabras = (t) => normalizarNombre(t).replace(/[^a-z0-9 ]/g, ' ').split(' ')
  .filter((w) => w && !PALABRAS_VACIAS.has(w)).map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w));

/** 0 a 1: qué tanto se parecen dos nombres de producto. */
export const parecido = (a, b) => {
  const A = new Set(palabras(a)); const B = new Set(palabras(b));
  if (!A.size || !B.size) return 0;
  const comunes = [...A].filter((w) => B.has(w)).length;
  const jaccard = comunes / new Set([...A, ...B]).size;
  const contenido = comunes === Math.min(A.size, B.size) && comunes >= 1 ? 0.75 : 0;
  return Math.max(jaccard, contenido);
};

const UMBRAL = 0.7;

/** Para cada producto sin código, el más parecido entre los que sí tienen (o null). */
export const proponerOrden = (productos) => {
  const conCodigo = productos.filter((p) => p.codigo != null);
  const sinCodigo = productos.filter((p) => p.codigo == null);
  let siguiente = Math.max(0, ...conCodigo.map((p) => Number(p.codigo) || 0)) + 1;
  return sinCodigo
    .sort((a, b) => a.descripcion.localeCompare(b.descripcion, 'es'))
    .map((p) => {
      const mejor = conCodigo.map((c) => ({ c, s: parecido(p.descripcion, c.descripcion) })).sort((x, y) => y.s - x.s)[0];
      const candidato = mejor && mejor.s >= UMBRAL ? mejor.c : null;
      return { producto: p, candidato, accion: candidato ? 'unir' : 'numerar', codigoNuevo: candidato ? null : siguiente++ };
    });
};

/** Recalcula los números nuevos según lo que se eligió (los que se unen no gastan número). */
export const numerar = (filas, productos) => {
  let siguiente = Math.max(0, ...productos.filter((p) => p.codigo != null).map((p) => Number(p.codigo) || 0)) + 1;
  return filas.map((f) => (f.accion === 'unir' && f.candidato ? { ...f, codigoNuevo: null } : { ...f, accion: 'numerar', codigoNuevo: siguiente++ }));
};

/** Grupos de productos que parecen el mismo (para sugerir qué unificar). Solo grupos de 2 o más. */
export const gruposParecidos = (productos) => {
  const grupos = []; const usado = new Set();
  productos.forEach((p, i) => {
    if (usado.has(p.id)) return;
    const g = [p];
    productos.slice(i + 1).forEach((q) => { if (!usado.has(q.id) && parecido(p.descripcion, q.descripcion) >= UMBRAL) g.push(q); });
    if (g.length > 1) { g.forEach((x) => usado.add(x.id)); grupos.push(g); }
  });
  return grupos;
};

/** Acciones para unificar: `ids` se archivan y pasan a ser alias de `principalId`. Si el principal no tiene código, hereda el menor de los otros. */
export const accionesUnificar = (productos, ids, principalId) => {
  const elegidos = productos.filter((p) => ids.includes(p.id));
  const principal = elegidos.find((p) => p.id === principalId);
  if (!principal || elegidos.length < 2) return [];
  const codigos = elegidos.map((p) => p.codigo).filter((c) => c != null);
  const heredado = principal.codigo == null && codigos.length ? Math.min(...codigos) : null;
  return elegidos.filter((p) => p.id !== principalId).map((p, i) => ({
    id: p.id, accion: 'unir', destinoId: principalId, ...(i === 0 && heredado != null ? { codigoDestino: heredado } : {}),
  }));
};
