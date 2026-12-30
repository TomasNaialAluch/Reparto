// Dónde entran al celular el operario, el chofer y los gerentes: la página de La Trinidad.
const PUBLICADA = 'https://frigorificolatrinidad.com.ar';

/** En esta compu (desarrollo o versión de prueba con la base local) es la misma dirección, en el puerto de esa página. */
export const direccionEquipo = ({ local = import.meta.env.DEV, ubicacion = window.location } = {}) =>
  `${local ? `${ubicacion.protocol}//${ubicacion.hostname}:4321` : PUBLICADA}/cuenta`;
