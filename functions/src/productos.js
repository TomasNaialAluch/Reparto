// Productos que se venden en la página del negocio (repo Latrinidadcortes, src/data/products.json).
// El bot los reconoce aunque no estén cargados en el catálogo de cortes. Si cambian allá, cambiarlos acá.
import { normalizarNombre } from './compartido/nombres.js';

export const PRODUCTOS = [
  'Bondiola', 'Carré', 'Churrasquito', 'Jamón', 'Matambrito', 'Paleta', 'Manta', 'Puro cerdo', 'Ribs',
  'Solomillo', 'Chorizo mezcla', 'Chorizo bombón', 'Salchicha fresca', 'Morcilla atada', 'Morcilla bombón',
  'Morcilla rosca', 'Panceta ahumada', 'Huesito', 'Patita', 'Ochi',
];

// Cortes que se piden con varios nombres (dicho por el frigorífico): [el que queda, ...los otros].
const SINONIMOS = [
  ['Manta', 'pecho', 'pechito', 'pecho manta'],
  ['Jamón', 'pernil', 'perniles', 'pernil de cerdo', 'pernil cerdo', 'jamon de cerdo'],
  ['Molleja', 'mollejas'],
  ['Riñon', 'riñones'],
  ['Chinchulin', 'chinchu', 'chinchulines'],
  ['Salchicha', 'salchichas', 'salchicha fresca', 'salchichas frescas'],
  ['Churrasquito', 'churrasquito 1°'],
  ['Ahumada', 'panceta ahumada'],
  ['Chorizo Puro Cerdo', 'puro', 'puro cerdo'],
  ['Salchicha Viena', 'viena', 'veina', 'salchichas viena', 'salchicha de viena', 'salchichas de viena'],
];
// Nombres mal escritos en el catálogo cargado: el bot los muestra bien.
const MAL_ESCRITOS = { veina: 'Salchicha Viena', viena: 'Salchicha Viena' };

/** Deja un solo corte por grupo de sinónimos, con los otros nombres como alias. */
const unir = (cortes) => {
  let lista = cortes.map((c) => {
    const bien = MAL_ESCRITOS[normalizarNombre(c.nombre)];
    return bien ? { ...c, nombre: bien, nombreNormalizado: normalizarNombre(bien) } : c;
  });
  for (const [principal, ...otros] of SINONIMOS) {
    const clave = normalizarNombre(principal);
    const elegido = lista.find((c) => normalizarNombre(c.nombre) === clave);
    if (!elegido) continue;
    const otrosNombres = new Set(otros.map(normalizarNombre));
    const repetidos = lista.filter((c) => c !== elegido && otrosNombres.has(normalizarNombre(c.nombre)));
    const alias = [...new Set([...(elegido.alias || []), ...repetidos.flatMap((c) => [c.nombre, ...(c.alias || [])]), ...otros])];
    lista = lista.filter((c) => !repetidos.includes(c)).map((c) => (c === elegido ? { ...c, alias } : c));
  }
  return lista;
};

/** El catálogo cargado más los productos de la página que le falten. Lo cargado tiene prioridad. */
export const conProductos = (cortes = []) => {
  const cargados = new Set(cortes.flatMap((c) => [c.nombre, ...(c.alias || [])]).map(normalizarNombre));
  const faltan = PRODUCTOS.filter((nombre) => !cargados.has(normalizarNombre(nombre))).map((nombre) => ({
    id: `web_${normalizarNombre(nombre).replaceAll(' ', '_')}`,
    nombre,
    nombreNormalizado: normalizarNombre(nombre),
    alias: [],
  }));
  return unir([...cortes, ...faltan]);
};
