# Operarios y choferes (etapa 4)

> **Las pantallas del celular se mudaron a la página de La Trinidad** (repo Latrinidadcortes, `src/equipo/`). Operarios, choferes y
> gerentes entran por la misma dirección que los clientes, `/cuenta`, y ahí cada uno recibe solo su parte. En Mi Reparto, `/operario`,
> `/chofer` y `/celu` muestran el enlace. Acá quedan la lógica (`src/acciones`, `src/hooks`, `src/compartido`), las reglas y `/entregas`.

Tres pantallas, según el permiso de la persona (se da en "Equipo y accesos"):

| Pantalla | Permiso | Qué hace |
|---|---|---|
| `/operario` | `kilos` | Carga los kilos de los pedidos y cuenta el stock real |
| `/chofer` | `chofer` (nuevo) | Comparte la ubicación, informa entregas y cobros |
| `/entregas` | `reparto` o gerente | Ve la camioneta, las entregas, el efectivo que tiene que volver, y pasa los cobros a Mi Reparto |

Quien tiene solo `kilos` o solo `chofer` entra directo a su pantalla y no recibe los avisos del bot.
`chofer` es más angosto que `reparto`: no lee clientes ni la lista de Mi Reparto. Sí lee los pedidos enteros, con el total de su boleta.

## Cómo están pensadas

`/operario` y `/chofer` son **primero para el celular** y para gente grande, poco acostumbrada a la tecnología: letra de 20 px o más, botones de 56 px o más de alto, una pregunta por pantalla y pocas opciones. El botón "atrás" del celular vuelve un paso. Piezas en `src/equipo/` de Latrinidadcortes. El detalle va en `/entregas`, que es de escritorio.

## Ubicación del chofer (la va a usar el seguimiento de clientes)

Un solo documento por reparto, que se pisa con la última posición. No hay historial.

`chofer_ubicaciones/{repartoId}`, donde `repartoId` es el id en `pedidos_repartos` y el campo `repartoId` de cada pedido:

| Campo | Qué es |
|---|---|
| `repartoId`, `fecha` | A qué reparto y día (`YYYY-MM-DD`) corresponde |
| `chofer`, `nombre` | Usuario y nombre. **No mostrárselos al cliente** |
| `lat`, `lng`, `precision` | Punto y margen de error en metros |
| `velocidad`, `rumbo` | m/s y grados, o `null` |
| `activo` | `false` cuando deja de compartir |
| `ts` | Hora del servidor |

- Se manda como mucho cada 20 segundos, y solo si se movió 30 metros o pasaron 90 segundos.
- Está en vivo si `activo` es verdadero y `ts` tiene menos de 5 minutos: usar `estadoUbicacion` de `src/utils/ubicacionChofer.js`.
- **Clientes:** la base no los deja leer este documento. Tiene que pasar por una función del servidor que verifique que el pedido es de ese cliente, busque su `repartoId` y devuelva solo `lat`, `lng` y la hora, y solo mientras el pedido no esté entregado.

## Recorrido

Al facturar un reparto se guarda en `pedidos_repartos/{id}`: `recorrido: { paradas: [{ id, clienteId, nombre, detalle, lat, lng }], sinUbicar, armado }`. El `id` es el del pedido. Usa la dirección de entrega y, si no hay, la fiscal. Los clientes sin ubicar en el mapa van al final: se ubican en Zonas > Clientes. Se arma de nuevo desde `/entregas`. Código: `src/utils/recorridoReparto.js` y `src/acciones/recorridoReparto.js`.

## Entregas y cobros

En el mismo `pedidos/{id}`:
- `entrega: { estado: 'por-entregar' | 'entregado' | 'no-entregado', hora, por }`
- `visita: { cerca, llego, descargo, por }`, las horas de "Estás llegando", "Llegué" y "Ya descargué". Son optativas.
- `cobros: [{ id, monto, medio: 'efectivo' | 'transferencia', hora, por }]`. Solo se agrega. Un error se corrige con otro renglón en negativo que apunta al original (`anula`).

`entrega` no cambia el `estado` del pedido. "Pasar a Mi Reparto" completa quién pagó en la lista de ese reparto y no toca las filas con un pago cargado a mano: si no coinciden, avisa. Además la función `cobrosALista` lo hace sola cada vez que el chofer entrega o cobra, con las mismas reglas.

Los gerentes ven cada paso en su app del celular (`useNovedadesReparto`), mientras la tienen abierta. Con la app cerrada todavía no llega ningún aviso.

## Stock real

`stock_conteos` guarda cada conteo (no se edita) y `stock_real/{corte}` el último de cada corte. No toca compras ni ventas.

## Límites de hoy

- En la **página**, el navegador corta la ubicación si se apaga la pantalla o se cambia de app, y lo anotado sin señal se pierde si se cierra antes de que vuelva. La [app para Android](https://github.com/TomasNaialAluch/Latrinidadcortes/blob/main/app-chofer/README.md) resuelve las dos cosas.
- Los kilos del operario necesitan señal.
- Lo que quedó sin pagar todavía no pasa a la Hoja del Día.
- Falta comparar el stock real con el que debería haber, y el control de estar en la planta.

## Probar

`npm run demo` y abrir `operarios.html?pantalla=entregas` (datos de mentira). Las del celular, con la [versión de prueba](README-VERSION-DE-PRUEBA.md). Reglas: `npm run test:reglas`.

Para publicar: página, función `equipoCrear`/`equipoActualizar` (conocen el permiso `chofer`) y reglas de la base (`npm run reglas`).
