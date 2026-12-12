# Funciones de Firebase: asistente de IA

En esta carpeta también vive el bot de Pedidos (`chatWeb`, ver `README-PEDIDOS-BACKEND.md`).

El chat de Home AI (`Chat IA`) habla con dos funciones callable:

| Función | Qué hace |
|---|---|
| `chatAsistente` | Recibe la conversación, llama a Gemini con herramientas y devuelve texto + acciones (abrir pantalla, cambio propuesto). |
| `confirmarAccion` | Aplica o cancela un cambio que la IA propuso y el usuario confirmó. |

No hay clave de Gemini: el servidor usa la identidad del proyecto.

## Cómo funciona la seguridad

- Solo usuarios con sesión iniciada pueden llamar a las funciones.
- La IA **lee** únicamente las colecciones de `LEIBLES` (`agente.js`).
- La IA **no escribe nunca directo**: `proponer_cambio` guarda un pendiente en `asistente_acciones` y recién `confirmarAccion` lo aplica, solo si lo confirma el mismo usuario que lo originó y una sola vez.
- Solo se puede crear/actualizar en `ESCRIBIBLES` (`agenda`, `pedidos`, `contactos`, `pesadas`). **No se puede borrar.** Para habilitar o quitar colecciones, editá esa lista.

## Puesta en marcha

1. En `functions/.env`: `ASISTENTE_CORREOS=uno@gmail.com,otro@gmail.com`. Vacía = no entra nadie.
2. Publicar: `firebase deploy --only functions:chatAsistente,functions:confirmarAccion,functions:consumoAsistente`.

Usa Gemini por Vertex AI con la identidad del proyecto: no hay clave. Por ahora es de solo lectura
(`soloLectura: true` en `src/asistente.js`), con tope de 100 consultas por día.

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
- Las reglas de Firestore actuales permiten leer y escribir a cualquier usuario con sesión; eso incluye `asistente_acciones`. Un usuario con acceso a la consola del navegador podría alterar esa colección, aunque las funciones validan dueño, estado y colección antes de aplicar nada.
