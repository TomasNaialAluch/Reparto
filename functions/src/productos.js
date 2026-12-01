// Productos que se venden en la página del negocio (repo Latrinidadcortes, src/data/products.json).
// El bot los reconoce aunque no estén cargados en el catálogo de cortes. Si cambian allá, cambiarlos acá.
import { normalizarNombre } from './compartido/nombres.js';

export const PRODUCTOS = [
  'Bondiola', 'Carré', 'Churrasquito', 'Jamón', 'Matambrito', 'Paleta', 'Pechito', 'Puro cerdo', 'Ribs',
  'Solomillo', 'Chorizo mezcla', 'Chorizo bombón', 'Salchicha fresca', 'Morcilla atada', 'Morcilla bombón',
  'Morcilla rosca', 'Panceta ahumada', 'Huesito', 'Patita', 'Ochi',
];

/** El catálogo cargado más los productos de la página que le falten. Lo cargado tiene prioridad. */
export const conProductos = (cortes = []) => {
  const cargados = new Set(cortes.flatMap((c) => [c.nombre, ...(c.alias || [])]).map(normalizarNombre));
  const faltan = PRODUCTOS.filter((nombre) => !cargados.has(normalizarNombre(nombre))).map((nombre) => ({
    id: `web_${normalizarNombre(nombre).replaceAll(' ', '_')}`,
    nombre,
    nombreNormalizado: normalizarNombre(nombre),
    alias: [],
  }));
  return [...cortes, ...faltan];
};
