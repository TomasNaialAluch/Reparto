# Pedidos: mapa de Google Maps para marcar recorridos y zonas

**Contenido:** Parte A (secciones 1 a 10): dibujar zonas y recorridos. Parte B (al final): clientes fijos en el mapa, mejor recorrido y ver si un pedido nuevo es viable ese día.

**Estado:** investigación. No hay nada implementado. Este documento es para decidir antes de tocar código.
**Dónde va:** en **Pedidos** de Mi Reparto (repo `Reparto`), la parte donde se arman los pedidos (`src/components/pedidos/`, sobre todo `dia/PedidosDiaTab.jsx` y `dia/NuevoPedidoModal.jsx`).
**Relación con otro trabajo:** hay otro hilo armando la tabla "Días y zonas de reparto" y la dirección de entrega que carga el bot. El mapa tiene que **apoyarse en esa tabla**, no competir con ella. Esos cambios todavía no están en GitHub, así que las partes de abajo que dependen de ellos están marcadas como "a confirmar".

# PARTE A: zonas y recorridos dibujados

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

---

# PARTE B: clientes fijos en el mapa, mejor recorrido y viabilidad de cada pedido

## B1. Qué se quiere

1. A los **clientes fijos del reparto** se les carga la **dirección** (una vez, en su ficha).
2. Hay una vista donde se **ven en el mapa todos los locales** del día, y se va viendo el **recorrido**.
3. El sistema propone el **mejor recorrido posible** (el orden de paradas más corto).
4. Cuando **entra un pedido por el bot**, el sistema ya sabe si **es viable llevarlo ese día** y avisa.

## B2. Cómo funciona, de punta a punta

```
Ficha del cliente fijo ──► dirección ──► se convierte UNA vez en lat/lng (Geocoding)
                                                   │
Pedidos del día (app + bot) ────────────────────────┤
                                                   ▼
                              Mapa del día: locales como marcadores
                                                   │
                                  Mejor recorrido (Routes / Route Optimization)
                                                   │
Pedido nuevo por el bot ──► ¿cae en una zona de ese día? ──► ¿entra en el recorrido? ──► viable / no viable
```

## B3. Cargar las direcciones de los fijos

- Se agrega a la ficha del cliente: `direccion` (texto), `ubicacion {lat, lng}`, `geoVerificada` (si alguien confirmó el punto) y opcionalmente `horarioApertura`/`horarioCierre` del local y `minutosDeParada`.
- Al guardar la dirección se geocodifica **una sola vez** (Geocoding) y se guarda. Con **Autocomplete** de Places al escribir se evitan errores de tipeo.
- **Ajuste a mano:** el punto se puede arrastrar en el mapa. Para locales mal ubicados por Google (altura de calle, esquinas) este es el control más útil.
- Los clientes **sin dirección** o con la ubicación sin confirmar se marcan en una lista de "faltan direcciones", para que se vea qué falta cargar.
- Importante: la ficha del cliente y la dirección que carga el bot deben terminar en los **mismos campos** (ver A, sección 6). A confirmar contra los cambios del otro hilo.

## B4. Vista del recorrido del día

- Selector de **día**. Muestra los locales con pedido ese día como marcadores numerados por orden de visita, y la línea del recorrido.
- Panel lateral con la lista de paradas (se pueden reordenar arrastrando, como en la parte A) y los totales: **kilómetros, tiempo de manejo, tiempo total con paradas, hora estimada de llegada a cada local**.
- Botón **"Optimizar recorrido"**: calcula el mejor orden y lo propone. La persona acepta o deja el suyo. No se cambia nada solo.
- Botón **"Abrir en Google Maps"**: link con las paradas para que el repartidor lo siga desde el celular (sirve para pocas paradas; si son muchas, se parte en tramos).
- Se puede ver a la vez la **capa de zonas** de la parte A.

## B5. Cómo se calcula el mejor recorrido

| Cantidad de paradas | Herramienta | Notas |
|---|---|---|
| Hasta unas 25 | **Routes API** (`computeRoutes` con `optimizeWaypointOrder: true`) | Devuelve el orden óptimo y el trazado por calle. Una sola consulta. |
| Más de 25, varias restricciones (horarios de cada local, tiempo máximo del día, más de un vehículo) | **Route Optimization API** | Más potente y más cara. Solo si hace falta. |
| Estimación rápida sin gastar | Distancia en línea recta + heurística propia en el navegador | Sirve para el "¿viable?" instantáneo; la consulta de Google lo confirma. |

Datos que hay que definir para que el cálculo sea realista: **punto de salida y regreso** (depósito), **hora de salida**, **minutos de parada por cliente** y si se considera **tráfico**. Con tráfico se usa Routes "Pro" (más caro) y conviene fijar la hora de salida para que la estimación tenga sentido.

**Cuándo se recalcula:** solo cuando cambia algo (pedido nuevo, pedido cancelado, cliente reordenado) y al apretar "Optimizar". No cada vez que se abre la pantalla. Eso mantiene las consultas dentro del margen gratis (ver tabla de la sección 2).

## B6. Viabilidad de un pedido que entra por el bot

Cuando llega un pedido (o una dirección de entrega nueva), el sistema hace estas comprobaciones **en orden, de la más barata a la más cara**:

1. **¿Tiene dirección ubicable?** Si es cliente fijo, ya está. Si no, se geocodifica; si no se puede, queda **"revisar a mano"**.
2. **¿Cae en una zona que se reparte ese día?** Prueba punto-en-polígono local, sin costo. (Usa la tabla "Días y zonas de reparto".)
3. **¿Se pidió antes de la hora de corte?** Parámetro configurable (por ejemplo, pedidos hasta las 18 h para el día siguiente).
4. **¿Entra en el recorrido del día?** Se inserta la parada nueva en el mejor lugar del recorrido actual y se mide el **costo extra** (km y minutos). Se compara con los límites configurados: máximo de paradas, máximo de horas o kilómetros de la jornada, ventana horaria del local.
5. **Resultado:**
   - **Viable:** se agrega al día y se avisa al cliente.
   - **Viable con desvío grande:** se agrega pero queda marcado para que una persona decida (el desvío extra se ve en el aviso).
   - **No viable ese día:** se ofrece el **próximo día en que esa zona se reparte** y se avisa a una persona si hace falta.

Esto cambia lo que hoy hace el bot: hoy no promete zonas ni plazos fuera de las preguntas frecuentes (`README-PEDIDOS-BOT.md`). La respuesta de viabilidad sería la **primera vez que el bot afirma algo calculado**, así que conviene:

- que **la primera etapa solo avise a una persona** ("pedido nuevo, entra / no entra al recorrido del martes") y no responda al cliente solo;
- activar la respuesta automática al cliente más adelante, cuando se confíe en el cálculo.

## B7. Datos nuevos

- Ficha de cliente: `direccion`, `ubicacion`, `geoVerificada`, `minutosDeParada`, horarios del local (opcional).
- `pedidos_config`: depósito `{lat, lng}`, `horaSalida`, `horaCorte`, `maxParadas`, `maxHorasJornada`, `maxKmJornada`, `desvioMaximoMin`.
- `pedidos_recorridos/{fecha}`: orden de paradas, distancia, duración, trazado (como texto codificado), `calculadoEn`, y un indicador de si ya quedó desactualizado.
- En cada pedido: `viabilidad` `{estado, desvioMin, desvioKm, motivo, calculadoEn}`.
- El cálculo de viabilidad corre en una **Cloud Function** (ya hay `functions/`), porque el bot vive ahí y la clave de servidor no debe estar en el navegador.

## B8. Costos esperables

Con un reparto de unas decenas de clientes fijos y un recorrido por día:

- Geocodificar cada dirección **una vez**: unas decenas de consultas en total, no por mes.
- Cargas de mapa: una por vez que se abre la vista. Con uso de una o pocas personas, queda dentro de las 10.000 gratis.
- Recorrido: una consulta por recálculo. Con recálculo solo ante cambios, son pocas por día.
- El "¿viable?" del bot hace una consulta por pedido nuevo, y lo anterior (zona, hora de corte) descarta casos sin gastar.

No es una cifra garantizada; depende del uso real y de los precios vigentes. Por eso se recomienda un **tope de gasto y alertas** en Google Cloud desde el primer día.

## B9. Plan por etapas (Parte B)

1. **Direcciones en la ficha** del cliente fijo (con Autocomplete, geocodificación única y punto ajustable) y lista de "faltan direcciones".
2. **Vista del día**: locales en el mapa y paradas en lista, sin optimizar. Se ve **dónde** va a haber que ir.
3. **Mejor recorrido**: botón "Optimizar", totales y horas estimadas de llegada.
4. **Viabilidad de pedidos nuevos**: se calcula y **solo se muestra a una persona** (en Hoy y en el pedido).
5. **Respuesta automática por el bot** y propuesta de próximo día disponible.
6. **Opcional:** varios vehículos, ventanas horarias de los locales, tráfico.

## B10. Preguntas para decidir (Parte B)

1. ¿Desde dónde sale y adónde vuelve el reparto? ¿Es siempre el mismo punto?
2. ¿Hay **un solo vehículo/repartidor** por día o varios?
3. ¿A qué hora sale, y hasta qué hora es razonable seguir repartiendo?
4. ¿Cuántos minutos se demora en cada local, más o menos? ¿Varía mucho entre clientes?
5. ¿Algunos locales tienen **horario** en que reciben (por ejemplo, solo de mañana)?
6. ¿Hasta qué hora se puede pedir para entregar al día siguiente (hora de corte)?
7. ¿Qué es "no viable" para ustedes: más de X paradas, más de X horas, más de X km, o un desvío mayor a X minutos?
8. ¿Se quiere que el bot **le conteste al cliente** si entra o no, o que solo avise a una persona?
9. ¿Cuántos clientes fijos hay aproximadamente, y cuántos pedidos entran por día? (Define si alcanza la Routes API o conviene Route Optimization.)
