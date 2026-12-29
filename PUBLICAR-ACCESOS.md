# Publicar los accesos (etapas 1 a 3): orden y cómo volver atrás

Los mails de los gerentes **no están en GitHub** (el repo es público). Viven en `acceso-correos.json` (fuera de git; hay una copia en la carpeta privada del proyecto, `accesos/acceso-correos.json`, y un ejemplo en `acceso-correos.ejemplo.json`). `npm run reglas` arma con ellos `firestore.rules`, `storage.rules` y `functions/src/gerentes.json`. Sin mails no genera nada, para no dejar a todos afuera.

## Antes de empezar
1. Copiar `acceso-correos.json` a la raíz del repo y correr `npm run reglas`.
2. `npm run test:reglas` (emulador, necesita Java), `npx vitest run` y `cd functions && npm test`: todo en verde.
3. En Firebase > Authentication: **Proveedores** con Google y "Correo y contraseña" activados. (El anónimo se puede apagar al final.)
4. Cada gerente (los dos) tiene que haber entrado una vez con su Google en la página nueva.

## Orden (nadie queda afuera en el medio)
1. **Índices** de la base: `firebase deploy --only firestore:indexes` (los del rediseño; no cambian el acceso).
2. **Funciones**: `firebase deploy --only functions` (suma `equipoCrear` y `equipoActualizar`; no cambia nada de lo que ya andaba).
3. **Página**: `npm run build` y `firebase deploy --only hosting`. La página nueva ya funciona con las reglas viejas. Recargar bien (Ctrl+Shift+R) en las compus y celulares, y entrar con Google. Quien tenía sesión anónima se sale solo.
4. **Probar** que los dos gerentes entran y ven todo, y que en "Equipo y accesos" se puede crear una persona de prueba.
5. **Reglas, al final**: `firebase deploy --only firestore:rules,storage`. Desde acá el anónimo y las cuentas ajenas quedan afuera.
6. Probar de nuevo: gerente entra; una cuenta de Google cualquiera ve "Esta cuenta no tiene acceso"; el bot de WhatsApp y el asistente siguen respondiendo.
7. Si Firebase pide permiso para que Storage lea la base (las reglas de archivos miran las fichas), aceptarlo.

Por qué en ese orden: si las reglas salieran antes que la página, la página vieja (con acceso anónimo) se quedaría sin datos.

## Si algo falla: volver atrás
- **Reglas** (lo más delicado, se deshace en un minuto): Firebase > Firestore > Reglas > *Historial* y publicar la versión anterior. Lo mismo en Storage. O: `git show 9ded54e:firestore.rules > firestore.rules` y `firebase deploy --only firestore:rules` (vuelve a "cualquiera con sesión", así que la sesión anónima otra vez sirve; usar solo para salir del paso).
- **Página**: Firebase > Hosting > *Historial de versiones* > revertir a la anterior.
- **Funciones**: son nuevas y nadie las usa aún; si molestan, `firebase functions:delete equipoCrear equipoActualizar`.
- Si un gerente quedó afuera por un mail mal escrito: corregir `acceso-correos.json`, `npm run reglas` y volver a publicar solo las reglas.
