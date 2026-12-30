// La lupita está en varias barras y la ventana es una sola (montada en App): se avisan con un evento.
export const EVENTO_BUSCADOR = 'mireparto:buscador';
export const abrirBuscador = () => window.dispatchEvent(new Event(EVENTO_BUSCADOR));
