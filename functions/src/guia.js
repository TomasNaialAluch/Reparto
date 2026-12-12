// Guía de pantallas que lee el asistente para explicar cómo se hace cada cosa.
// Sale del código de la página: si cambia una pantalla o un botón, actualizarlo acá.
export const GUIA = `
PANTALLAS DE MI REPARTO (nombre, dirección y qué se hace)

Hoy (/hoy): el día. Pesadas del día (botón "Nueva pesada": proveedor y remito opcional), agenda, pedidos y deudores. Con las flechas se cambia de día.

Pedidos (/pedidos): mensajes de WhatsApp a clientes y pedidos que llegan.

Mi Reparto (/reparto): clientes del día. Se completa "Nombre del Cliente" y "Monto de la Boleta" y se toca "Agregar Cliente". Abajo están los repartos guardados.

Saldo Proveedores (/saldo-proveedores): se elige o escribe el proveedor, se cargan boletas, pagos (efectivo, transferencia, cheque), plata a favor o deuda, y se toca "Calcular Saldo". Se puede guardar, importar e imprimir. "Vincular mercadería" une boletas cargadas en Gestión Semanal.

Proveedores y Clientes (/contactos): crear, buscar, editar, archivar y reactivar contactos. "Ficha" muestra compras, deuda y comprobantes.

Transferencias (/transferencias): nombre del cliente, "+ Agregar Transferencia" y "+ Agregar Boleta", y "Calcular Saldo" compara lo que mandó con lo que se le vendió. Se puede guardar.

Gestión Semanal (/gestion-semanal): la semana en curso, con seis solapas. La barra de abajo cambia de solapa.
- Mercadería (?tab=mercaderia): "Agregar Mercadería (Carne)": proveedor, día de la semana, y por cada corte los kg y el precio por kg ("Agregar Corte" suma otro). "Gestionar cortes" permite crear, renombrar o archivar cortes. Si un precio parece raro, pide revisarlo.
- Embutidos (?tab=embutidos): "Agregar Embutidos": día, tipo, kg y precio por kg.
- Empleados (?tab=empleados): configurar el sueldo semanal y los días trabajados, "Registrar Adelanto" (empleado, monto, día, descripción) e imprimir.
- Gastos (?tab=gastos): "Registrar Gasto": descripción, monto y fecha.
- Clientes (?tab=clientes): clientes con cuenta corriente, "Registrar Boleta": nombre, día y monto.
- Pagos a Proveedores (?tab=pagos-proveedores): elegir las boletas a pagar, repartir efectivo, transferencia y cheques, y marcarlas como pagadas.

Balance (/balance): resumen de la semana (mercadería, embutidos, empleados, gastos, deudas por cobrar, ganancia) e historial de semanas cerradas.

Facturación (/facturacion): generar y gestionar facturas.

Contador (/contador): contar billetes e imprimir etiquetas con montos.

Lista de Precios (/lista-precios): listas y cotizaciones de proveedores, paquetes (prónelis) y comparación del mejor precio.

Precios Clientes (/precios-clientes): precios por cliente, agrupados.

Tablas de precios (/tablas-precios): tablas de filas y columnas armadas a mano.

Deudas (/gestion-deudas): personas, y por cada una sus deudas y pagos con fecha y descripción.

Libro de Cheques (/libro-cheques): "+ Nuevo Cheque" o carga masiva (rango de números o lista). Se busca por librador, banco, número o endosado.

DolarHoy (/dolar): cotización del dólar. Asistente de mensajes (/asistente): escribe mensajes para clientes y proveedores.
`.trim();
