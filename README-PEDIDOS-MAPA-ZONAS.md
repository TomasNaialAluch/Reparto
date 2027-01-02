# Mi Reparto: mapa, zonas y recorridos (Google Maps)

Pantalla **Días y zonas de reparto**, en `/zonas` (página "Zonas" del menú; `/pedidos/zonas` redirige ahí).
Sirve para armar los recorridos del reparto sobre un mapa de Google, marcar zonas y saber si conviene llevar un pedido nuevo.
Este archivo reemplaza al README de planificación anterior: lo que estaba planeado y ya está hecho figura acá como hecho.

## Qué hace hoy

La pantalla tiene cuatro solapas.

**Recorridos**
- **Repartos fijos:** los repartos son días fijos de la semana (lunes a sábado) y el recorrido de cada día se repite todas las semanas.
- **Reparto programado:** un recorrido para una fecha puntual, cualquier día (también domingo). Va aparte del fijo; si coinciden, se ven por separado.
- Se agregan paradas buscando una dirección, un barrio de Capital o un cliente, tocando el mapa, o cargando de una vez los clientes fijos del día o los pedidos de la fecha.
- Las paradas se reordenan arrastrando. "Ordenar el mejor camino" usa Google (Routes) y dibuja la línea del recorrido en dorado.
- Muestra hora de llegada a cada parada, kilómetros totales, duración y a qué hora vuelve. "Abrir en el celular" arma un link de Google Maps (lleva hasta 10 paradas).
- Una parada puede ser "solo esta semana": vale únicamente para esa fecha y no cambia el reparto fijo.
- **Unir días:** dos días (por ejemplo martes y viernes) pueden compartir un solo recorrido; un cambio en uno se ve en el otro. Se marcan con una línea dorada en el botón del día y se pueden separar (cada uno queda con una copia).
- **Copiar a otro día:** copia el recorrido a otro día y después cada uno va por su lado. Si el destino ya tiene paradas, pregunta antes de reemplazar.
- "Probar un pedido nuevo": dice si una dirección entra en el recorrido de ese día sin pasarse de paradas, horas, kilómetros o desvío (ver Ajustes).

**Zonas y días**
- Dibujar una zona sobre el mapa (con Terra Draw) o armarla tocando **barrios de Capital** (48 barrios, datos abiertos de la Ciudad).
- Cada zona tiene color y días de reparto; se puede editar, pausar o borrar. Las zonas armadas por barrios no se editan a mano.
- Incluye la tabla de días y zonas en texto que ya existía, que es la que lee el bot.

**Clientes**
- Ubicar la dirección de cada cliente en el mapa una sola vez (se guarda en la ficha, `contacto.ubicacion`), mover el punto si Google lo puso mal y confirmarlo.

**Ajustes**
- Puntos de salida: hoy el negocio (C. José E. Rodó 6341, CABA). Se puede editar y agregar más de uno por si hay varios locales; uno queda como activo.
- Parámetros: hora de salida (08:00), hora de corte (18:00), minutos por parada (10), máximo de paradas (25), horas de jornada (8), kilómetros de jornada (150), desvío máximo (30 min), velocidad (25 km/h) y factor de calles (1,3) para las estimaciones sin Google.

Diseño: se usó la estética de Pedidos y Facturación (azul oscuro, dorado, grises), pensada para escritorio; en celular se puede usar pero no es lo principal.

## Cómo está armado

Todo está en el repo Reparto.

- Página: `src/pages/ZonasReparto.jsx` y `ZonasReparto.css`.
- Componentes: `src/components/pedidos/zonas/` (mapa, panel de recorridos, buscador, lista de paradas, zonas, clientes, ajustes).
- Lógica: `src/hooks/useRecorridoDia.js` (recorridos, uniones, copias), `src/hooks/useMapaReparto.js` (zonas y ajustes), `src/utils/mapaReparto.js` (distancias, orden de paradas, viabilidad; con tests en `mapaReparto.test.js`) y `src/utils/cargarGoogleMaps.js` (carga de Google, direcciones, búsqueda, rutas).
- Barrios: `src/data/barriosCaba.json` (se carga solo cuando se usa).
- Librerías nuevas: `terra-draw` y `terra-draw-google-maps-adapter`, para dibujar y editar zonas.

### Datos en Firestore
- `pedidos_zonas/{id}`: nombre, color, días, polígono (guardado como texto GeoJSON porque Firestore no admite listas anidadas), activa, barrios.
- `pedidos_config/mapa_reparto`: puntos de salida y parámetros.
- `pedidos_recorridos/semana-{1..6}`: paradas del recorrido fijo de cada día (1 = lunes ... 6 = sábado).
- `pedidos_recorridos/uniones`: qué días comparten recorrido (día → día que guarda las paradas).
- `pedidos_recorridos/especial-{fecha}`: reparto programado de una fecha.
- `pedidos_recorridos/{fecha}`: paradas "solo esta semana" de esa fecha, con su orden.
- Fichas de contactos: `contacto.ubicacion` con latitud, longitud y si fue verificada.
- Lo que ya existía no se tocó: `pedidos_config/zonas_reparto` (la tabla de días en texto que usa el bot) y los recorridos por fecha anteriores, que se siguen leyendo como paradas extra de esa fecha.

## Google Cloud (ya configurado)

- Proyecto **mi-reparto-mapas**, en la cuenta jaluch@gmail.com (no es el proyecto de Firebase de la app).
- **APIs activadas y permitidas para la clave (4):** Maps JavaScript, Geocoding, Places (New) y Routes. Route Optimization no.
- **Clave restringida a 3 sitios:** `http://localhost:5173/*`, `https://mireparto.web.app/*` y `https://mireparto.firebaseapp.com/*`. Si se publica en otra dirección hay que sumarla en la clave.
- **Map ID** (para los marcadores avanzados): `1136bde86409a71b42364605`, tipo JavaScript vectorial. No es secreto.
- **Alerta de gasto:** USD 10 por mes, con avisos por mail al 50, 90 y 100 %. Solo avisa, no corta el servicio. Un tope duro se puede poner en las cuotas de cada API.
- **Facturación:** el proyecto está en la prueba gratis (USD 300 de crédito por 90 días). No apretar "Actualizar" en Google Cloud, porque eso pasa a cuenta paga.
- Google pidió una carga previa de USD 50 para activar la facturación. Según lo hablado, queda como crédito y se devuelve si se cierra la cuenta de facturación. Si se cierra, el mapa deja de funcionar.
- **Sin tarjeta:** el plan alternativo hablado fue OpenStreetMap, que no está implementado.

## Cómo configurarlo en esta compu

1. En la carpeta del proyecto, crear `.env.local` (está ignorado por git, no se sube) con:
   - `VITE_GOOGLE_MAPS_API_KEY=` la clave (se copia de la consola de Google Cloud, en Credenciales, con "Mostrar clave")
   - `VITE_GOOGLE_MAPS_MAP_ID=1136bde86409a71b42364605`
2. `npm run dev` y abrir `http://localhost:5173/zonas`.
3. Sin clave la pantalla igual abre y avisa que falta; funciona todo lo que no necesita Google, con estimaciones en línea recta.

**La clave nunca va escrita en el repo ni en este archivo.** Para publicar el sitio hay que tener `.env.local` presente en la compu donde se hace el `npm run build`, porque Vite mete la clave al armar la página. Si se publica desde otra compu, hay que copiarle ese archivo.

## El mapa de la camioneta (Entregas y cobros, y la cuenta del cliente)

- Los dos leen la posición que manda la app del chofer (`chofer_ubicaciones/{repartoId}`). El cliente la recibe por `clienteSeguimiento`: solo con su pedido en el reparto de hoy, redondeada, y hasta que se entrega.
- Los colores están en `src/utils/mapaCamioneta.js`. Ese mapa va **sin Map ID**: con Map ID, Google ignora los colores puestos por código.
- **Mi Reparto** usa la clave de siempre. **La página de La Trinidad** necesita una propia, `PUBLIC_GOOGLE_MAPS_API_KEY` en su `.env.local`, al construirla. Conviene otra clave y no la misma, porque esa página es pública:
  - sitios: `https://frigorificolatrinidad.com.ar/*` y `https://frigorifico-la-trinidad.web.app/*` (y `www.` si se usa);
  - única API: Maps JavaScript;
  - cuota "Map loads per day" en 300: así nunca pasa de las 10.000 aperturas gratis por mes.
- Cada vez que alguien abre el mapa cuenta como una apertura; que la camioneta se mueva no suma. Pasadas las 10.000 son USD 7 cada 1.000 (precio visto el 2/1/2027).
- **Ojo con la prueba gratis de Google Cloud (90 días):** al terminar, sin pasar a cuenta paga, Google corta los mapas. Pasar a cuenta paga no cobra nada mientras se esté dentro de lo gratis, pero pide tarjeta.

## Cómo se usa (armar un reparto)

1. Entrar a Pedidos, "Días y zonas de reparto", solapa Recorridos.
2. Elegir el día de la semana (o "Reparto programado" y la fecha).
3. Agregar paradas: buscar, tocar el mapa o cargar los clientes fijos de ese día.
4. Apretar "Ordenar el mejor camino", ajustar arrastrando y mirar kilómetros y horas.
5. Para que el martes y el viernes sean iguales, en el martes elegir "Usarlo también otro día… viernes".
6. Para que los clientes fijos aparezcan solos, cargarles la dirección y los días en su ficha y ubicarlos en la solapa Clientes.

## Qué falta

- **Publicar** (a la fecha de este archivo, lo nuevo se ve solo en la compu local) y confirmar que el sitio publicado tenga la clave al construirse.
- Cargar las direcciones y los días de los clientes fijos y ubicarlos en el mapa.
- Marcar las zonas reales, por barrios o a mano.
- **Bot de WhatsApp:** que pregunte la dirección a los clientes y use el recorrido para decir si un pedido entra ese día. No está conectado y, cuando se conecte, empezar avisando solo al dueño, no al cliente.
- Probar la pantalla con todos los datos reales y ajustar parámetros (paradas máximas, jornada, desvío).
- Puntos de salida adicionales si se abren más locales (el modelo ya lo admite).
- Opcional: un tope duro de gasto por API y la alternativa sin tarjeta (OpenStreetMap).
