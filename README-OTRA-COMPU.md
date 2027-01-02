# Abrir Mi Reparto en otra compu, con la base real

Para cargar boletas y precios desde esa compu, sin publicar nada. **Lo que se carga queda en la base de verdad**, la misma de siempre.

## Pasos

Hace falta [Node 22](https://nodejs.org) (`node -v` para ver cuál hay) y Git.

1. Traer lo último. Si Reparto ya está en esa compu, dentro de su carpeta:
   ```
   git checkout master
   git pull
   ```
   Si no está: `git clone https://github.com/TomasNaialAluch/Reparto.git` y después `cd Reparto`.
2. `npm install`
3. `npm run dev`
4. Abrir **http://localhost:5173** y entrar con Google, con la cuenta de siempre.

Arriba tiene que decir, en rojo, **"Base real: lo que cargues queda"**. Si dice "Prueba: datos de mentira", se abrió la versión de prueba:
cerrar esa terminal, abrir otra y repetir el paso 3.

El mapa de zonas y las direcciones necesitan además el `.env` de la compu de siempre. Para cargar boletas no hace falta.

## Cargar las boletas y dejar los precios

1. **Facturación** → **Nueva boleta de venta**.
2. Elegir el cliente (si no existe, "+ Crear cliente nuevo") y la fecha, y sumar los productos con sus kilos y su precio.
3. Abajo aparece tildado **"Guardar en la ficha … los precios que no tenía"**: al guardar la boleta, esos precios quedan en su ficha y la
   próxima boleta ya los trae puestos.
4. Si la ficha ya tenía otro precio, no se pisa. Para cambiarlo hay que tildar **"Cambiar también los que ya tenía con otro precio"**.

Los precios guardados se ven y se corrigen en Facturación → **Clientes y precios**.

## La Trinidad (clientes y celular del equipo)

En la carpeta `Latrinidadcortes`: `git checkout main`, `git pull`, `npm install` y `npm run dev`. Se abre en **http://localhost:4321** y la
cuenta en `/cuenta`. También usa la base real: un pedido o un comprobante de ahí es de verdad.

## Lo que todavía no anda (hasta que se publique)

Lo publicado es `e3afa91` (31/12). Desde entonces cambiaron reglas y funciones, y contra la base real falta publicarlas para:

- La venta que carga el operario: buscar el cliente y mandarla para aprobar (función `operarioClientes` y reglas).
- En el asistente de gerentes, los pedidos dictados en tarjetas, la grilla y los kilos para tocar (`chatAsistente`). Lo demás del
  asistente anda con la versión publicada.
- Crear usuarios, cambiar claves y cerrar aparatos hablándole al asistente (las funciones del asistente). A mano, desde "Equipo y accesos", anda.
- Lo nuevo del asistente: imprimir, fotos de pagos, direcciones, zonas, mejor orden, mover filas de tablas y cambiar el monitor
  (las funciones del asistente). Direcciones, zonas por kilómetros y calles usan además la clave de Google Maps en `.env.local`.
- Del chofer: los botones "Llegué" y "Ya descargué" (reglas), y que lo que cobra pase solo a la lista de Mi Reparto (función
  `cobrosALista`). La app de Android necesita las dos cosas publicadas antes de instalarla.
- El bot nuevo, que contesta siempre y toma los datos de las compras grandes (`webhookWhatsApp`, `chatWeb` y `clienteChat`). El chat
  de la página local habla con el bot publicado, que es el viejo. Las funciones se publican antes que las páginas, o con ellas.
- Saldos iniciales: se puede armar la lista, corregirla y bajar la copia. **Aplicar los saldos no**: la pantalla no deja hasta que estén
  publicadas las funciones y la página, porque la página vieja no conoce la fecha y sumaría dos veces. Ojo: lo que se corrige en
  la lista queda guardado (sin tocar saldos), y "Crear ficha" y "Es otro nombre de…" cambian Contactos en el momento.

Para probar eso sin publicar está la versión con datos de mentira: `README-VERSION-DE-PRUEBA.md` (ahí lo que no anda es la IA).
