# Aparatos: aviso cuando el equipo entra desde uno nuevo

La primera vez que una cuenta del equipo entra desde una compu o un celular, los gerentes reciben un mail con la persona, el aparato, la
hora y la zona aproximada. Vale para Mi Reparto y para la parte del equipo de La Trinidad. Los clientes no entran en esto.

En **Equipo y accesos > Aparatos** están todos, con buscador, filtro y páginas de 10, y se puede cerrar la sesión de cualquiera. El botón
del mail solo abre esa lista: cerrar se confirma ahí.

## Cómo funciona
- La página llama a `aparatoRegistrar` al ingresar (`src/contexts/FirebaseContext.jsx`). La función (`functions/src/aparatos.js`) anota la
  sesión en `equipo_sesiones` y el aparato en `equipo_aparatos`, y manda el mail.
- **No se puede saltear:** sin la sesión anotada, las reglas de la base y de archivos y las funciones no contestan nada. Esas dos
  colecciones las escribe solo el servidor.
- Cerrar un aparato corta su sesión en el momento. Si vuelven a entrar desde ahí con la clave, llega otro aviso.
- Bloquear a alguien o cambiarle la clave cierra todas sus sesiones.
- Si el mail no sale, la persona entra igual, queda escrito en la lista y se reintenta cuando entra alguien (hasta 5 veces, durante 7 días).
- Contra la base de prueba no se manda ningún mail.

## Lo que hay que saber
- El aparato se reconoce por un código guardado en el navegador. Otro navegador, el modo incógnito o borrar los datos cuentan como nuevo.
  Para no llenar de mails, la misma cuenta, con el mismo tipo de aparato y desde la misma conexión, avisa una vez por día; igual queda en la lista.
- El nombre del aparato lo dice el navegador y la zona sale de la conexión: orientan, no prueban nada.
- La zona la averigua ipwho.is y, si no contesta, geojs.io. Se les manda **solo la dirección de la conexión**, sin nombre ni cuenta. Son
  gratis y sin clave. Si no contestan, el mail sale igual y dice "No se pudo saber".
- El primer día llega un mail por cada aparato que ya se usa.

## Configurar los mails (una vez)
1. Crear una casilla de Gmail para esto, prenderle la verificación en dos pasos y generar una **contraseña de aplicación** en
   https://myaccount.google.com/apppasswords (16 letras).
2. En la carpeta de Reparto: `firebase functions:secrets:set CORREO_SMTP`. Pide el valor y no lo muestra. Va así, con la barra en el medio:
   `casilla@gmail.com|abcd efgh ijkl mnop`. No va en el chat ni en GitHub.
3. La misma casilla y la misma contraseña sirven en Firebase > Authentication > Plantillas > Configuración de SMTP, para el mail de
   "Olvidé mi clave" de los clientes (`smtp.gmail.com`, puerto 465, SSL).

El secreto tiene que existir para poder publicar las funciones. Para publicar sin casilla todavía, poner `sin-configurar`: todo anda, sin
mails. Al cambiarlo, publicar de nuevo `aparatoRegistrar`.

## Publicar
Orden: secreto, funciones, enseguida Mi Reparto, reglas y La Trinidad. Con las funciones nuevas, las páginas que quedaron abiertas no pueden usar
el asistente ni cambiar el equipo hasta recargarlas; con las reglas nuevas, no ven datos. Conviene hacerlo todo junto, con el negocio cerrado.
Después de publicar, entrar desde un celular con datos y mirar que la zona y la conexión del mail sean las de ese celular.

Volver atrás: publicar las reglas anteriores (historial de Firebase) y las funciones anteriores (`git checkout` de la versión de antes y
`firebase deploy --only functions`). Las dos cosas: las funciones también piden la sesión anotada.

## Pruebas
`npm run test:reglas`, `npm run test:cuentas` y `npm run prueba:aparatos` (con navegadores, ver README-VERSION-DE-PRUEBA.md).
