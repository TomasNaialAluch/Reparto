// La segunda pantalla del negocio. No pasa por la base: se habla con la ventana abierta en ESTA misma computadora.
import { enviarEstadoPantalla, hayPantallaAbierta, mostrarBoletaEnPantalla } from '../hooks/usePantallaNegocio';
import { boletaParaPantalla } from '../utils/pantallaNegocio';

const CERRADA = 'La pantalla del cliente no está abierta en esta computadora. Abrila desde Herramientas > Pantalla del negocio.';

export const mostrarBoleta = async (boleta) => {
  if (!(await mostrarBoletaEnPantalla(boletaParaPantalla(boleta)))) throw new Error(CERRADA);
};
/** modo: 'carrusel' (las animaciones) o 'apagada' (en negro). */
export const cambiarPantalla = async (modo) => {
  if (!(await hayPantallaAbierta())) throw new Error(CERRADA);
  enviarEstadoPantalla({ modo });
};
