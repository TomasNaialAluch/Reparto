# Funciones de Firebase: asistente de IA

En esta carpeta también vive el bot de Pedidos (`chatWeb`, ver `README-PEDIDOS-BACKEND.md`).

El chat de Home AI (`Chat IA`) habla con dos funciones callable:

| Función | Qué hace |
|---|---|
| `chatAsistente` | Recibe la conversación, llama a Gemini con herramientas y devuelve texto + acciones (abrir pantalla, cambio propuesto). |
| `interpretarAudio` | Pasa a texto una nota de audio (hasta 2 minutos). No guarda el audio ni hace nada: el texto va después a `chatAsistente`. |
| `confirmarAccion` | Aplica o cancela un cambio que la IA propuso y el usuario confirmó. |

No hay clave de Gemini: el servidor usa la identidad del proyecto.

## Cómo funciona la seguridad

- Entra solo el equipo: los gerentes de Google de la lista y las personas con ficha activa en `equipo`, dentro de su horario (`permisosDe` en `src/equipo.js`).
- Cada uno ve y prepara solo lo que sus permisos dejan. Los permisos salen del mismo lugar que las acciones: el árbol de la app.
- La IA **no escribe nunca**: arma una tarjeta. La persona confirma y guarda la página con su propia cuenta, así también valen las reglas de Firestore.

## De dónde salen las acciones

- **El árbol** (`src/utils/arbolApp.js`) es la única fuente: secciones, pantallas, qué hace cada una, a dónde lleva, qué datos pide y con qué permiso. La IA lo recorre con `ver_mapa` y arma las tarjetas con `preparar_accion` (`src/accionesArbol.js`).
- **Quién guarda**: `src/acciones/ejecutores.js` en la página, con las mismas funciones que usan las pantallas.
- Para agregar una acción: la función en `src/acciones/`, su línea en el árbol, su línea en `ejecutores.js`, su caso en `src/acciones/asistente.test.js` y `npm run sync` en esta carpeta. Si falta algo, las pruebas avisan.
- Las cuentas (quién debe, saldos, balance, sumas y dólar) están en `src/consultasAsistente.js`.

## Puesta en marcha

1. Los gerentes de Google van en `src/gerentes.json` (no está en el repositorio, que es público); el resto se da de alta en Equipo.
2. Publicar: `firebase deploy --only functions:chatAsistente,functions:interpretarAudio,functions:confirmarAccion,functions:consumoAsistente`.

Usa Gemini por Vertex AI con la identidad del proyecto: no hay clave. Tiene un tope de 100 consultas y 100 audios por día.

## Probar la lógica sin desplegar

```bash
cd functions
npm test
```

Las pruebas usan una base y un modelo falsos: no gastan la API ni tocan datos reales.

## Notas

- Motores y precios: `src/motores.js`. El gasto del mes queda en `asistente_consumo/AAAA-MM`.
- Región: `us-central1` (la que usa por defecto el cliente). El bot de Pedidos usa `southamerica-east1`.
- Las consultas de la IA envían a Gemini los datos que lee (clientes, saldos, etc.) para poder responder.
