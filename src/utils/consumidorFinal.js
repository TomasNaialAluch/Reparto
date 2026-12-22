// "Consumidor final" es un cliente más, que se llama así: lo usan las ventas a gente sin nombre.
// Si ya tiene ficha se usa esa; si no, se muestra uno "virtual" y la ficha se crea recién al guardar la boleta.
import { normalizarNombre } from './nombres';

export const NOMBRE_CONSUMIDOR_FINAL = 'Consumidor final';

export const esConsumidorFinal = (cliente) => normalizarNombre(cliente?.nombre) === normalizarNombre(NOMBRE_CONSUMIDOR_FINAL);

/** La ficha de Consumidor final si existe, o una sin id (virtual) lista para mostrar. */
export const consumidorFinalDe = (clientes = []) => (
  clientes.find(esConsumidorFinal)
  || { id: null, nombre: NOMBRE_CONSUMIDOR_FINAL, roles: { cliente: true }, virtual: true }
);
