# Bot para clientes identificados: menú, últimos pedidos y pagos

Un cliente se identifica por el teléfono de su ficha de Proveedores y Clientes (`clienteDe`): un número sin ficha, o repetido en dos fichas, **no se identifica y no ve nada privado**.

## Menú (lista desplegable de WhatsApp)
Opciones 1 a 7 como siempre; el id de cada fila es el número, así escribir "6" funciona igual. Opción 8 **Informar un pago** solo para el **teléfono principal** de la ficha (los teléfonos extra ven pedidos pero no informan pagos). Si la lista falla, sale el mismo menú como texto.

- **6 · Mis últimos pedidos**: los últimos 3 del cliente (fecha, estado y renglones; sin precios ni saldos).
- **4 · Mis precios**: mientras Facturación no tenga precios por ficha, un cliente identificado pasa a una persona (queda en Hoy como "Pide sus precios"). Un número desconocido sigue recibiendo la lista general. **Pendiente (etapa 3):** leer el precio de la ficha cuando Facturación esté lista.

## Pagos por transferencia
Flujo: `8` → monto → foto o PDF del comprobante (**obligatorio**) → queda **por confirmar**.
- Se guarda en `pagos_recibidos` (cliente, monto, fecha, teléfono de origen, comprobante, `posibleDuplicado`) y el archivo en Storage `comprobantes/{clienteId}/…` (jpg, png, webp o pdf, hasta 10 MB).
- Se ve en **Pedidos > Pagos recibidos**, donde un administrador compara con el banco y **Confirma** o **Rechaza**.
- Estados: `por_confirmar` → `confirmado` | `rechazado`. **Ningún estado modifica saldos** (se conectará más adelante).
- Si el comprobante no se puede guardar, no se anota el pago y se le avisa al cliente.

## Para publicar
1. `firebase deploy --only storage` (reglas en `storage.rules`; hay que tener Storage activado en la consola).
2. `firebase deploy --only functions` y hosting para la pestaña nueva.
3. Cuando WhatsApp reciba imágenes, confirmar con un aviso real de Meta la forma de `image` / `document` en `leerAviso`.
