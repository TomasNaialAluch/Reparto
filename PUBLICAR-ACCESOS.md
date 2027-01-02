# Publicar los accesos (etapas 1 a 3): orden y cómo volver atrás

> **Qué versión publicar.** Este instructivo es para el commit **`2c90cc1`** (diseño nuevo y accesos).
> La rama principal ya tiene más cosas. Para publicar exactamente esa:
> `git pull`, `git checkout 2c90cc1`, `npm install`, seguir los pasos de abajo y al terminar `git checkout master`.
> Para publicar todo lo de `master` de una vez, ver "Publicar todo" al final.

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
> Si ya se publicó el aviso de aparatos nuevos, volver atrás también pide las funciones anteriores: ver README-APARATOS.md.
- **Reglas** (lo más delicado, se deshace en un minuto): Firebase > Firestore > Reglas > *Historial* y publicar la versión anterior. Lo mismo en Storage. O: `git show 9ded54e:firestore.rules > firestore.rules` y `firebase deploy --only firestore:rules` (vuelve a "cualquiera con sesión", así que la sesión anónima otra vez sirve; usar solo para salir del paso).
- **Página**: Firebase > Hosting > *Historial de versiones* > revertir a la anterior.
- **Funciones**: son nuevas y nadie las usa aún; si molestan, `firebase functions:delete equipoCrear equipoActualizar`.
- Si un gerente quedó afuera por un mail mal escrito: corregir `acceso-correos.json`, `npm run reglas` y volver a publicar solo las reglas.

## Publicar todo (lo que está en `master`)
Los mismos pasos, con estas diferencias:
1. **Índices**, igual.
   **Secreto de los mails**, antes de las funciones: `firebase functions:secrets:set CORREO_SMTP` (qué poner, en README-APARATOS.md). Sin él no
   se pueden publicar.
2. **Funciones, siempre antes que las páginas**: `firebase deploy --only functions`. Suma las cuentas de clientes, el envío de
   comprobantes, el seguimiento, las acciones del asistente (`chatAsistente`, `confirmarAccion`) y las notas de voz (`interpretarAudio`), y la que prepara a la
   madrugada el clima y las noticias de la pantalla (`publicidadDelDia`, usa Cloud Scheduler).
   `noticiasInicio` deja una vez por hora los titulares del widget del Inicio; hasta publicarla, ese widget solo anda con `npm run dev`.
   Las páginas nuevas las llaman: publicadas al revés, dan error.
   También `cobrosALista`, que pasa lo que cobra el chofer a la lista de Mi Reparto. Es la primera que arranca con un cambio en la base:
   Firebase puede pedir activar Eventarc y, la primera vez, fallar por permisos recién dados. Esperar unos minutos y repetir.
3. **Mi Reparto** (hosting), como arriba.
4. **Reglas** de la base y de archivos (`npm run reglas` antes). La pantalla del local con pedidos necesita juntas las reglas, las
   funciones y la página. Sin estas reglas no andan las cuentas de clientes ni la entrada del
   equipo por La Trinidad, así que van **antes** que esa página.
5. **La Trinidad**, al final, desde Latrinidadcortes: `npm install` y `npx firebase deploy --only hosting --project mireparto-14d64`. El
   operario y el chofer pasan a entrar por `/cuenta`: avisarles ese día.
6. **La app del chofer** se instala después de las funciones y las reglas: ver `app-chofer/README.md` en Latrinidadcortes. Lo mismo las de
   gerentes, operarios y clientes: ver `apps/README.md`. Sin las funciones y las reglas publicadas no se puede entrar.

Antes de esto, avisar a quien ya use `/operario` o `/chofer` en Mi Reparto: esas direcciones pasan a mostrar el enlace nuevo.

**Desde qué compu.** `npm install` de Latrinidadcortes baja Reparto con git. Si Reparto es privado, esa compu tiene que haber entrado a
GitHub con una cuenta que lo vea: si `git pull` anda en la carpeta de Reparto, alcanza. Lo mismo si algún día publica un servicio
automático: va a necesitar su propia llave de lectura.
