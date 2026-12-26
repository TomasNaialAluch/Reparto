# Pedidos: mapa de Google Maps para marcar recorridos y zonas

**Estado:** investigación. No hay nada implementado. Este documento es para decidir antes de tocar código.
**Dónde va:** en **Pedidos** de Mi Reparto (repo `Reparto`), la parte donde se arman los pedidos (`src/components/pedidos/`, sobre todo `dia/PedidosDiaTab.jsx` y `dia/NuevoPedidoModal.jsx`).
**Relación con otro trabajo:** hay otro hilo armando la tabla "Días y zonas de reparto" y la dirección de entrega que carga el bot. El mapa tiene que **apoyarse en esa tabla**, no competir con ella. Esos cambios todavía no están en GitHub, así que las partes de abajo que dependen de ellos están marcadas como "a confirmar".

## 1. Qué se quiere

Un mapa de Google Maps dentro de Pedidos donde se pueda **marcar**:

- **Zonas**: áreas dibujadas (polígonos) que dicen "esto es la zona X, se reparte los días Y".
- **Recorridos**: el orden de las paradas de un día, con la línea que las une.

Y que sirva para el armado de pedidos: ver en qué zona cae la dirección de un pedido y cómo queda el recorrido del día.

## 2. Lo más importante que encontré

1. **La librería de dibujo de Google (`drawing`) ya no existe.** Estuvo deprecada desde agosto de 2025 y desde mayo de 2026 no está disponible ([avisos de deprecación de Google](https://developers.google.com/maps/deprecations)). Casi todos los tutoriales viejos de "dibujar polígonos en Google Maps" usan esa librería y **ya no sirven**.
2. **El reemplazo oficial es Terra Draw**, una librería de código abierto que Google muestra como ejemplo ([ejemplo de Google](https://developers.google.com/maps/documentation/javascript/examples/map-drawing-terradraw)). Dibuja polígonos, líneas y puntos sobre el mapa de Google, y se pueden editar arrastrando los vértices.
3. **`google.maps.Marker` está deprecado.** Hay que usar `AdvancedMarkerElement` (necesita un Map ID). `KmlLayer` tampoco está disponible, así que no sirve importar archivos KML directo al mapa.
4. **Cuesta plata, pero con margen gratis.** Google da una cantidad gratis por mes por tipo de servicio (para cargas de mapa y geocodificación son 10.000 eventos; para rutas "Pro", 5.000). Un reparto chico probablemente no los supere. Hay que tener la facturación de Google Cloud activada igual ([precios](https://developers.google.com/maps/billing-and-pricing/pricing)).

| Servicio | Para qué | Gratis por mes | Después, por 1.000 |
|---|---|---|---|
| Dynamic Maps | Mostrar el mapa | 10.000 | USD 7 |
| Geocoding | Dirección a coordenadas | 10.000 | USD 5 |
| Routes (Essentials) | Ruta con paradas en el orden dado | 10.000 | USD 5 |
| Routes (Pro) | Ruta con tráfico | 5.000 | USD 10 |
| Route Optimization (un vehículo) | Ordenar las paradas solo | 5.000 | USD 10 |
| Autocomplete | Sugerir direcciones al escribir | 10.000 | USD 2,83 |

Los valores son de la página de precios al 25/12/2026 y Google los cambia. Verificar antes de decidir.

## 3. Opciones para dibujar las zonas

| Opción | Cómo funciona | Pros | Contras |
|---|---|---|---|
| **A. Terra Draw sobre Google Maps** (recomendada) | El usuario dibuja el polígono en el mapa dentro de la app | Es lo que recomienda Google, dibujo y edición cómodos, se guarda como GeoJSON | Librería nueva para el proyecto, hay que armar la barra de herramientas |
| B. Polígonos de Google a mano (`google.maps.Polygon` con `editable: true`) | Se crea un polígono y se arrastran sus puntos | Sin librería extra | Hay que programar a mano "empezar a dibujar", "cerrar", "borrar" |
| C. Dibujar en Google My Maps y traer el resultado | Se dibuja afuera y se exporta | Cero programación de dibujo | No queda integrado, hay que importar archivos a mano, KML directo ya no se muestra |
| D. Zonas por lista (barrios o códigos postales) sin dibujar | Cada zona es una lista de barrios | Muy simple, ya es parecido a la tabla de zonas | No es "marcar en el mapa", no cubre calles partidas |

## 4. Opciones para los recorridos

- **Manual (primera etapa):** el usuario ordena las paradas arrastrando (el proyecto ya usa `@dnd-kit`). El mapa dibuja los marcadores numerados y una línea. Es lo que más se parece a "marcar recorridos".
- **Con calles reales:** la API **Routes** (`computeRoutes`) devuelve el trazado por calle entre las paradas, hasta 25 intermedias por pedido. Cuesta por consulta.
- **Orden automático:** Route Optimization, o Routes con `optimizeWaypointOrder`, propone el orden más corto. Útil después, no hace falta al principio.
- **Pasar el recorrido al celular del repartidor:** un link de Google Maps con paradas (`https://www.google.com/maps/dir/?api=1&origin=...&destination=...&waypoints=...`) no cuesta nada y abre la app. Tiene un tope de paradas, así que sirve para recorridos cortos o partidos en tramos.

## 5. Cómo encajaría en la app

**Pantallas (siguiendo el diseño NEWLOOK ya existente):**

1. **Pestaña o panel "Mapa" en Pedidos**, con dos modos:
   - *Zonas*: dibujar, nombrar, elegir color y días de reparto de cada zona.
   - *Recorrido del día*: ver las entregas del día como marcadores, ordenar, y ver la línea.
2. **En el armado del pedido** (`NuevoPedidoModal`): al cargar la dirección, mostrar a qué zona cae y si el día elegido coincide con los días de esa zona.

**Datos (propuesta, en Firestore):**

- `pedidos_zonas/{id}`: `nombre`, `color`, `dias[]`, `poligono` (GeoJSON, **guardado como texto** porque Firestore no admite arreglos anidados), `activa`.
- En cada pedido o ficha de cliente: `direccionEntrega` (texto), `ubicacion` `{ lat, lng }`, `zonaId` (calculado).
- `pedidos_recorridos/{fecha}`: lista ordenada de `pedidoId`, más la ruta calculada si se pide.

**Lógica clave:** "¿esta dirección cae en alguna zona?" se resuelve en el navegador o en una función con la prueba punto-en-polígono (por ejemplo con `@turf/boolean-point-in-polygon`). No gasta consultas de Google.

**Dirección a coordenadas:** se geocodifica **una sola vez** cuando se guarda la dirección y se guardan `lat`/`lng`. No se vuelve a consultar cada vez que se abre el mapa. Esto es lo que más ahorra plata.

## 6. Conexión con la tabla "Días y zonas de reparto" y el bot

*(A confirmar cuando esos cambios estén en GitHub.)*

- Si la tabla ya define zonas con sus días, el mapa **no debería duplicarlas**: cada fila de la tabla puede ganar un campo opcional `poligono`. Primero se dibuja encima de lo que ya existe.
- Cuando el bot recibe una dirección de entrega, podría geocodificarla, ubicarla en una zona y responder si ese día se reparte ahí. Hoy el bot solo responde zonas y días con las preguntas frecuentes (`README-PEDIDOS-BOT.md`, sección de IA).
- Los dos caminos (alguien escribe la dirección en la app, o la manda el cliente por WhatsApp) tienen que terminar guardando lo mismo: texto, coordenadas y zona.

## 7. Seguridad y configuración

- La clave de Google Maps para el navegador **va a quedar visible**. Es normal, pero hay que **restringirla** en Google Cloud (solo los dominios de la app, solo las APIs usadas) y poner un **tope de gasto** y alertas de facturación.
- La geocodificación y las rutas con clave de servidor pueden ir por una Cloud Function (el proyecto ya tiene `functions/`), para no exponer esa clave.
- Variable nueva sugerida: `VITE_GOOGLE_MAPS_API_KEY` (igual que ya se usa `VITE_GEMINI_API_KEY`) y un Map ID para los marcadores avanzados.
- Los polígonos de zonas y las direcciones de clientes son datos del negocio: revisar `firestore.rules` para que solo los lea quien ya ve Pedidos.

## 8. Plan por etapas

1. **Mapa solo de lectura**: cargar Google Maps en Pedidos, geocodificar direcciones de pedidos y mostrar marcadores. Sirve para validar clave, costos y que se vea bien en el celular.
2. **Zonas dibujables** con Terra Draw: crear, editar, borrar, color y días. Guardado en `pedidos_zonas`.
3. **Zona automática** en el armado del pedido y en el bot.
4. **Recorrido manual del día**: ordenar paradas, línea en el mapa, link para abrir en Google Maps.
5. **Recorrido por calles y orden automático** (Routes / Route Optimization), solo si hace falta.

Cada etapa se ve y se prueba sola, como pide `README-PEDIDOS-IMPLEMENTACION.md`.

## 9. Preguntas para decidir

1. ¿Las zonas son áreas dibujadas (A) o alcanza con una lista de barrios (D)? Si hay calles que dividen una zona, conviene dibujar.
2. ¿El recorrido lo arma una persona a mano o se quiere que el sistema proponga el orden?
3. ¿Quién usa el mapa: solo quien arma los pedidos en la compu, o también el repartidor desde el celular?
4. ¿Hay una cuenta de Google Cloud con facturación activada, o hay que crearla? Es obligatoria para usar Maps.
5. ¿Una zona puede tener más de un día de reparto, y un día más de una zona? (Define cómo se arma `dias[]`.)
6. ¿Las direcciones de los clientes fijos ya están cargadas de forma ordenada, o hay que limpiarlas antes de geocodificar?

## 10. Recomendación

Empezar por la etapa 1 y 2 con **Terra Draw sobre Google Maps** (opción A), guardar las coordenadas una sola vez, y recién después pensar en rutas pagas. Es lo más parecido a lo pedido ("marcar recorridos y zonas" en el mapa) con el menor costo y sin depender de una librería que Google ya retiró.

## Fuentes

- [Deprecaciones de Google Maps](https://developers.google.com/maps/deprecations): fin de la librería Drawing, `Marker`, `KmlLayer`.
- [Dibujar en el mapa con Terra Draw](https://developers.google.com/maps/documentation/javascript/examples/map-drawing-terradraw).
- [Precios de Google Maps Platform](https://developers.google.com/maps/billing-and-pricing/pricing).
