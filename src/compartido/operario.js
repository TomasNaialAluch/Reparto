// Para la pantalla del operario (kilos de los pedidos y stock de la cámara). Ver sesion.js.
export { usePedidos } from '../hooks/usePedidos';
export { useCortes } from '../hooks/useCortes';
export { useStockReal } from '../hooks/useStockReal';
export { kgDe, renglonesDe } from '../utils/avancePedido';
export { getLocalDateString } from '../utils/date';
export { sumarDias } from '../utils/pesadas';
export { filtrarPorTexto } from '../utils/paginar';
export { claveCorte, leerKg, pareceRaro } from '../utils/stockReal';
// Ventas que manda a los gerentes (sin precios) y kilos que se les avisan.
export { clientesParaVender, mandarVenta, nuevoIdVenta } from '../acciones/ventasOperario';
export { faltaRevisar, kgPedidos, kilosDe, ORIGEN_OPERARIO } from '../utils/ventasOperario';
