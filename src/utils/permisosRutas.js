// Qué permiso pide cada pantalla. Es solo para mostrar u ocultar: lo que protege de verdad son las reglas de la
// base (reglas/firestore.plantilla), que miran lo mismo en cada pedido. Mantener las dos listas parecidas.
//
// Permisos: gerente (todo), facturar, kilos, reparto.
export const PERMISOS = ['gerente', 'facturar', 'kilos', 'reparto'];

// Cada ruta pide "alguno de" estos permisos. Lo que no está acá lo ve solo un gerente.
const PANTALLAS = [
  { prefijo: '/facturacion', alguno: ['facturar'] },
  { prefijo: '/pedidos', alguno: ['kilos'] },
  { prefijo: '/hoy', alguno: ['kilos', 'reparto'] },
  { prefijo: '/mi-reparto', alguno: ['reparto'] },
  { prefijo: '/reparto', alguno: ['reparto'] },
  { prefijo: '/zonas', alguno: ['reparto'] },
];
const LIBRES = ['/']; // el inicio lo ve cualquiera del equipo

const coincide = (ruta, prefijo) => ruta === prefijo || ruta.startsWith(`${prefijo}/`);

/** ¿Puede ver esta pantalla quien tiene estos permisos? */
export const puedeVerRuta = (ruta, { esGerente = false, permisos = [] } = {}) => {
  if (esGerente) return true;
  if (LIBRES.includes(ruta)) return true;
  const regla = PANTALLAS.find((p) => coincide(ruta, p.prefijo));
  return !!regla && regla.alguno.some((p) => permisos.includes(p));
};
