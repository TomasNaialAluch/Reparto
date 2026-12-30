# Acciones

Todo lo que la página **guarda, cambia o borra** se escribe acá, en funciones simples sin pantalla.
Las usan las pantallas (a través de sus hooks), el asistente y la app de gerentes: una sola lógica para todos.

- Las funciones reciben todo lo que necesitan (no miran la pantalla) y escriben en la base con la cuenta de quien
  las llama, así que los permisos los sigue controlando `reglas/firestore.plantilla`.
- El mapa de la app está en `src/utils/arbolApp.js`. Cada acción dice en `funcion` cuál de estas usa.
- El asistente y la app de gerentes las corren desde `ejecutores.js`.

**Para agregar algo nuevo:** 1) la función acá, 2) su acción en el árbol, 3) su línea en `ejecutores.js`,
4) `npm run sync` dentro de `functions/`. Si falta algún paso, las pruebas avisan cuál.
