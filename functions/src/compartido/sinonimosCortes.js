// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Cortes que se piden con varios nombres: el primero es el que se muestra, los otros son sinónimos.
// Lo usan la página (boletas, pedidos) y el bot, para que "manta" y "pechito" sean el mismo producto.
import { normalizarNombre } from './nombres.js';

export const GRUPOS_SINONIMOS = [
  ['Pechito', 'pecho', 'manta', 'pecho manta', 'pechito de cerdo'],
];

/** Al catálogo de productos de Facturación (con `descripcion` y `alias`) le suma los sinónimos de su grupo. No cambia nombres guardados. */
export const conSinonimosDeCortes = (productos = []) => productos.map((p) => {
  const propios = [p.descripcion, ...(p.alias || [])].map(normalizarNombre);
  const grupo = GRUPOS_SINONIMOS.find((g) => g.some((n) => propios.includes(normalizarNombre(n))));
  if (!grupo) return p;
  const ya = new Set(propios);
  return { ...p, alias: [...(p.alias || []), ...grupo.filter((n) => !ya.has(normalizarNombre(n)))] };
});
