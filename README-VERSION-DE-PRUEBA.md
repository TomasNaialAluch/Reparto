# Versión de prueba

Todas las apps juntas (Mi Reparto, gerentes en el celular, operario, chofer, pantalla del negocio y la página de La Trinidad con
"Mi cuenta") contra una base con datos de mentira. **No puede tocar la base real**: con `VITE_PRUEBA` / `PUBLIC_PRUEBA` puesto, si los
datos apuntan al proyecto real la página no arranca, y el cargador de datos se niega. Arriba siempre dice "Prueba: datos de mentira".

## En la compu (y en un celular con el mismo wifi)

Hace falta Node 22, Java 21 y los dos repositorios. La Trinidad instala lo que comparte con Mi Reparto como paquete, fijado a un
commit: si se cambió algo compartido, correr ahí `npm run compartido -- <rama>`.
La primera vez: `npm install` en Reparto, en `Reparto/functions` y en Latrinidadcortes, y tener `acceso-correos.json` (o la variable
`GERENTES_CORREOS`) como para publicar las reglas.

En cuatro terminales:

| Dónde | Comando | Qué es |
|---|---|---|
| Reparto | `npm run prueba:base` | la base, las cuentas y las funciones, en esta compu |
| Reparto | `npm run prueba:datos` | carga los datos de mentira (borra lo anterior; se repite para empezar de cero) |
| Reparto | `VITE_PRUEBA=emulador npm run dev -- --host` | Mi Reparto, puerto 5173 |
| Latrinidadcortes | `PUBLIC_PRUEBA=emulador npm run dev -- --host` | La Trinidad, puerto 4321 |
| Latrinidadcortes/app-chofer | `PUBLIC_PRUEBA=emulador npm run dev` | la app del chofer, puerto 4330 (optativa) |

En PowerShell la variable va antes, aparte: `$env:VITE_PRUEBA="emulador"; npm run dev -- --host`.
En el celular se entra con la dirección "Network" que muestran Mi Reparto y La Trinidad, por ejemplo `http://192.168.0.10:5173`. Si no abre, el
firewall de la compu tiene que dejar pasar los puertos 4321, 5001, 5173, 8080 y 9099. Usarlo solo en una red de confianza.

| Quién | Dónde | Usuario |
|---|---|---|
| Gerente | `:5173` en la compu, `:4321/cuenta` en el celular | `gerente` |
| Operario, chofer | `:4321/cuenta`, en el celular | `operario`, `chofer` |
| Solo facturación, solo reparto | `:5173` | `factura`, `reparto` |
| Clientes | `:4321/cuenta`, con mail y clave | `ana@ejemplo.com`, `beto@ejemplo.com`, `nueva@ejemplo.com` (sin vincular) |

La clave de todos es `prueba1234`.

**Lo que así no anda en el celular:** la ubicación del chofer y las notas de voz (el navegador los permite solo con `https`), y el
asistente de IA (la base de la compu no llega a la IA de Google). WhatsApp y las facturas electrónicas tampoco se prueban acá.

## En un celular de verdad, completo

Hace falta un proyecto de Firebase **aparte**, con plan Blaze (las funciones y la IA lo piden). Este camino está preparado pero
**todavía no se probó**:

1. Crear el proyecto; prender Firestore, Authentication (mail y clave) y Vertex AI.
2. Publicar ahí reglas, índices y funciones, siempre con `--project <id de prueba>`.
3. Cargar los datos: `PROYECTO=<id> CLAVE_PRUEBA=<una clave> npm run prueba:datos`.
4. Compilar las dos páginas con `VITE_PRUEBA` y `PUBLIC_PRUEBA` iguales a los datos del proyecto en JSON (`{"apiKey":…,"projectId":…}`)
   y subirlas a ese proyecto.

## El monitor del local

Abrir `:5173/pantalla` en el monitor, en pantalla completa y con un usuario que solo pese (en la prueba, `operario`): así, si alguien
toca el teclado, no llega a nada de plata. Lo que muestra lo cambia el gerente desde el asistente o desde "Segunda pantalla".

`npm run prueba:monitor`, con la base y Mi Reparto andando, lo recorre entero: pedidos, kilos, repartos, boleta y vuelta a publicidad.

## Prueba automática

`npm run prueba:gerentes`, con la base y la página de La Trinidad andando, recorre la app de gerentes en el celular: pedidos dictados,
grilla, kilos (también sin señal), pantalla del negocio y varias charlas.

`npm run prueba:cruce`, con las cuatro cosas de arriba andando y Playwright instalado, recorre todo con navegadores de verdad: el operario pesa,
el gerente hace la boleta y manda el comprobante, el cliente lo ve, el chofer entrega y cobra, y cada uno ve solo lo suyo. Vuelve a
cargar los datos al empezar. Las respuestas de la IA son un guion; las tarjetas para confirmar las arma el código real del asistente.

`npm run prueba:ventas`, con la base y La Trinidad andando, recorre la venta que carga el operario: la manda sin precios, el gerente la
corrige y la aprueba, sale la boleta, y los kilos que se cargan avisan una vez por pedido. También vuelve a cargar los datos.

`npm run prueba:chofer` recorre la app del chofer con un celular simulado: recorrido, llegadas, cobros, corte de señal y lo que ve el
gerente. Necesita también la app en el puerto 4330.

`npm run prueba:apps` recorre las apps instaladas de gerentes, operarios y clientes, con Android simulado. Necesita la base y, en
Latrinidadcortes/apps, `PUBLIC_PRUEBA=emulador npm run armar`.
