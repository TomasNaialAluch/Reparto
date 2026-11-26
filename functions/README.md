# Funciones de Firebase: asistente de IA

En esta carpeta también vive el bot de Pedidos (`chatWeb`, ver `README-PEDIDOS-BACKEND.md`).

El chat de Home AI (`Chat IA`) habla con dos funciones callable:

| Función | Qué hace |
|---|---|
| `chatAsistente` | Recibe la conversación, llama a Gemini con herramientas y devuelve texto + acciones (abrir pantalla, cambio propuesto). |
| `confirmarAccion` | Aplica o cancela un cambio que la IA propuso y el usuario confirmó. |

La clave de Gemini vive solo en el servidor (secret `GEMINI_API_KEY`); el navegador nunca la ve.

## Cómo funciona la seguridad

- Solo usuarios con sesión iniciada pueden llamar a las funciones.
- La IA **lee** únicamente las colecciones de `LEIBLES` (`agente.js`).
- La IA **no escribe nunca directo**: `proponer_cambio` guarda un pendiente en `asistente_acciones` y recién `confirmarAccion` lo aplica, solo si lo confirma el mismo usuario que lo originó y una sola vez.
- Solo se puede crear/actualizar en `ESCRIBIBLES` (`agenda`, `pedidos`, `contactos`, `pesadas`). **No se puede borrar.** Para habilitar o quitar colecciones, editá esa lista.

## Puesta en marcha (una sola vez)

1. **Plan Blaze.** Las Cloud Functions requieren el plan Blaze del proyecto `mireparto-14d64` (Firebase Console → Uso y facturación). Tiene nivel gratuito, pero hay que cargar una tarjeta.
2. **Clave de Gemini** (de https://aistudio.google.com/apikey):
   ```bash
   firebase functions:secrets:set GEMINI_API_KEY
   ```
3. **Desplegar** (desde la raíz del repo):
   ```bash
   firebase deploy --only functions
   ```

## Probar la lógica sin desplegar

```bash
cd functions
npm test
```

Las pruebas usan una base y un modelo falsos: no gastan la API ni tocan datos reales.

## Notas

- Modelo: `gemini-2.5-flash` (constante `MODELO` en `index.js`).
- Región: `us-central1` (la que usa por defecto el cliente). El bot de Pedidos usa `southamerica-east1`.
- Las consultas de la IA envían a Gemini los datos que lee (clientes, saldos, etc.) para poder responder.
- Las reglas de Firestore actuales permiten leer y escribir a cualquier usuario con sesión; eso incluye `asistente_acciones`. Un usuario con acceso a la consola del navegador podría alterar esa colección, aunque las funciones validan dueño, estado y colección antes de aplicar nada.
