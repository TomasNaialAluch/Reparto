# Saldos iniciales: arrancar las cuentas de cero

Pantalla `/saldos-iniciales` (Inicio → Gestión → Saldos iniciales, solo gerentes). Cada cuenta arranca un día con lo que se debe de verdad; lo anterior se sigue viendo, pero no suma.

## De dónde sale cada saldo
No hay una cuenta única: se juntan cuatro lugares. Positivo es a cobrar; negativo, a pagar.

| Lugar | Qué se toma | Dónde está |
|---|---|---|
| Deudas | La suma de sus movimientos | `deudaPersonas`, `deudaMovimientos` |
| Saldo Proveedores | Solo el último saldo | `clientBalances` |
| Mi Reparto | Lo que quedó sin cobrar | `repartos` |
| Boletas de proveedores | Las sin pagar de la semana abierta o cerrada en los últimos 7 días, si no estaban en el último saldo | `gestion_semanal` |

## Qué hace "Aplicar saldos iniciales"
Todo en una sola operación, y **solo agrega**:
- En Deudas, un movimiento contrario que cierra lo anterior (con fecha del día antes) y el saldo inicial.
- En Saldo Proveedores, un saldo nuevo con el monto inicial, que el próximo saldo puede traer.
- `config/arranque.desde`: repartos, saldos, boletas y saldos a favor anteriores a ese día dejan de sumar.

"Anular los saldos iniciales" saca lo agregado. El registro está en `saldos_arranque/aplicado` y lo corregido en `saldos_arranque/borrador`.
No cambian Ganancias, Balance ni la cuenta del cliente en la página (no muestra saldos). Transferencias compara cada cuenta por separado: tampoco cambia.

## Cambiar varias a la vez
Se ven por separado Clientes, Proveedores, y Cliente y proveedor. Se marcan algunas o todas las de la lista (según buscador y filtro) y se ponen en $0, se vuelve a lo del sistema o se marcan revisadas. Antes de aplicar dice cuántas son y cuánta plata, y después se puede deshacer. Cambia solo el borrador. Al cambiar de grupo se sueltan las marcadas, y en "Todos" no se pueden elegir todas juntas. "Solo repartos sin cobrar" muestra a los que deben únicamente por entregas sin cobro anotado.

## Antes de usarla con la base real
1. Publicar las funciones primero (el asistente lee la fecha para contestar quién debe) y después la página. Las reglas no cambian.
2. Copia completa: `node scripts/copia.mjs copiar copia-AAAA-MM-DD.json --proyecto <id> --base-real`. La pantalla además baja la de las cuentas.
3. Volver desde una copia: `node scripts/copia.mjs volver <archivo> --proyecto <id>`. Sin `--escribir` solo muestra qué cambiaría.

Las copias tienen datos de clientes: no se suben a GitHub.

Prueba: `npm run prueba:saldos`, con el emulador y la página de prueba andando.
