// Qué permiso pide cada pantalla. Es solo para mostrar u ocultar: lo que protege de verdad son las reglas de la
// base (reglas/firestore.plantilla), que miran lo mismo en cada pedido. Mantener las dos listas parecidas.
//
// Permisos: gerente (todo), facturar, kilos, reparto, chofer.
export const PERMISOS = ['gerente', 'facturar', 'kilos', 'reparto', 'chofer'];

// /pedidos es solo del gerente: junta mensajes y pagos de clientes. Quien carga kilos tiene /operario y la Hoja del día.
// Cada ruta pide "alguno de" estos permisos. Lo que no está acá lo ve solo un gerente.
const PANTALLAS = [
  { prefijo: '/facturacion', alguno: ['facturar'] },
  { prefijo: '/hoy', alguno: ['kilos', 'reparto'] },
  { prefijo: '/mi-reparto', alguno: ['reparto'] },
  { prefijo: '/reparto', alguno: ['reparto'] },
  { prefijo: '/zonas', alguno: ['reparto'] },
  // Etapa 4: pantalla del operario (kilos y stock), del chofer (entregas, cobros, ubicación) y de seguimiento del gerente.
  { prefijo: '/operario', alguno: ['kilos'] },
  { prefijo: '/chofer', alguno: ['chofer'] },
  { prefijo: '/entregas', alguno: ['reparto'] },
  // El monitor del negocio queda abierto solo: conviene una cuenta que nada más cargue kilos. Qué se ve lo elige un gerente.
  { prefijo: '/pantalla', alguno: ['kilos'] },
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

/**
 * Pantalla a la que va quien entra al inicio, si su trabajo es una sola cosa: el operario cae en sus kilos y
 * el chofer en sus entregas. Un gerente, o quien tiene varios permisos, ve el inicio de siempre (devuelve null).
 */
export const inicioPara = ({ esGerente = false, permisos = [] } = {}) => {
  if (esGerente || permisos.includes('gerente')) return null;
  const quedan = permisos.filter((p) => ['kilos', 'chofer'].includes(p));
  if (quedan.length !== permisos.length || quedan.length !== 1) return null;
  return quedan[0] === 'chofer' ? '/chofer' : '/operario';
};
