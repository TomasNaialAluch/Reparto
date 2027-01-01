// Para revisar desde la app de gerentes lo que mandó o cargó el operario. Ver sesion.js.
export { useVentasOperario } from '../hooks/useVentasOperario';
export { aprobarVenta, fichaDeVenta } from '../acciones/ventasOperario';
export { crearReparto, eliminarPedido } from '../acciones/pedidos';
export { useRepartosPedidos } from '../hooks/useRepartosPedidos';
export { useContactos } from '../hooks/useContactos';
export { useProductosFacturacion } from '../firebase/hooks';
export { conCliente, filasDeBoleta } from '../utils/pedidoABoleta';
export { calcular, faltaParaGuardar, preciosParaFicha } from '../utils/armadoBoleta';
export { leerPrecio } from '../utils/datosFiscales';
export { consumidorFinalDe, esConsumidorFinal } from '../utils/consumidorFinal';
export { cambiosContraLoMandado, huella, kilosDe } from '../utils/ventasOperario';
export { haceCuanto, aMillis } from '../utils/avisos';
export { destrabar, sonar } from '../utils/sonidoAvisos';
export { leerKg } from '../utils/stockReal';
export { filtrarPorTexto } from '../utils/paginar';
export { getLocalDateString } from '../utils/date';
