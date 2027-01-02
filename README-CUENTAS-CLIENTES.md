# Cuentas de clientes (página de La Trinidad)

Etapa 5 del plan maestro. La página está en el repo Latrinidadcortes (`/cuenta`); acá están el servidor (`functions/src/cuentasClientes.js`) y la pantalla del gerente (`/cuentas-clientes`).

- **El cliente nunca lee ni escribe la base.** Todo pasa por funciones `cliente*`. Qué cliente es sale de `clientes_cuentas/{uid}.clienteId`, nunca de lo que manda la página.
- **Estados:** `pendiente` (solo chat, sin datos), `vinculada` (sus pedidos, comprobantes y seguimiento), `bloqueada` (nada). Los cambia un gerente. Crear la cuenta no da acceso a nada: lo da el gerente al vincular. Si el mail no está confirmado, el servidor exige `comprobado: true` (el gerente ya llamó al teléfono de la ficha).
- **Confirmar el mail:** apagado. Se prende en "Cuentas de clientes" (`clientes_ajustes/ingreso.validarMail`). Prendido, a las cuentas con clave sin vincular se les pide tocar un enlace antes de seguir, y sin eso no se pueden vincular. Las de Google ya vienen confirmadas.
- **Olvidé la clave:** el mail lo manda Firebase y el enlace abre `/cuenta`, que pide la clave nueva y entra. Quien trabaja en La Trinidad entra con usuario, no recibe correos: la clave se la cambia un gerente en Equipo y accesos.
- **Pedidos del chat:** entran con `origen: 'web'` y `cuentaUid`. Los avisos internos (con ⚠ o `etiqueta`) no se le muestran al cliente.
- **Seguimiento:** lee `chofer_ubicaciones/{repartoId}` y `pedidos/{id}.entrega` (ver README-OPERARIOS-CHOFERES.md). Devuelve solo el punto redondeado a unos 100 metros y la hora, el día del reparto y hasta la entrega. El mapa es Google Maps con nuestros colores (`src/utils/mapaCamioneta.js`, el mismo de Entregas y cobros). Sin clave, o si Google la rechaza, muestra OpenStreetMap. Ver "El mapa de la camioneta" en README-PEDIDOS-MAPA-ZONAS.md.
- **Comprobante al chat:** `comprobanteAlChat` (permiso `facturar`) deja en la charla de las cuentas de ese cliente un mensaje con botón. Cada envío queda en `clientes_envios/{boletaId}`. No le avisa al cliente: lo ve al abrir la página. Por eso también devuelve `whatsapp: {numero, texto}` (o `null`), un mensaje ya escrito para avisarle o invitarlo desde el WhatsApp de quien manda, sin la API de Meta. En Mi Reparto se usa desde la ventana del comprobante, pestaña "Chat de la página" (`EnviarAlChat.jsx`).
- **Pantallas:** lo del cliente es para celular, con letra y botones grandes y pocas opciones. "Cuentas de clientes" es para escritorio.
- **Saldo:** no se muestra, porque hoy no hay un saldo confiable atado a la ficha del cliente.
- **Solo aparecen las boletas con `clienteId`.** Las viejas de Mi Reparto (nombre y monto) no lo tienen.

## Para publicar
1. Las reglas nuevas de la base (accesos) tienen que estar publicadas antes.
2. `firebase deploy --only functions,firestore:indexes` y esperar a que los índices terminen de armarse.
3. En Firebase > Authentication: "Correo electrónico/contraseña" activado, y los dominios de la página de La Trinidad en "Dominios autorizados".
4. Publicar Mi Reparto y después la página.
5. Los mails, en Firebase > Authentication > Plantillas (después de publicar la página, que tiene el logo):
   - **Restablecer la contraseña:** remitente "Frigorífico La Trinidad", asunto "Elegí tu clave nueva", responder a la casilla del negocio, y en el mensaje pegar `correos/restablecer-clave.html` (repo Latrinidadcortes).
   - **Personalizar la URL de la acción:** `https://frigorificolatrinidad.com.ar/cuenta`. Vale para todos los mails. Sin esto el enlace abre la página genérica de Firebase, que también funciona.
   - **Desde qué dirección sale:** sin tocar nada, `noreply@mireparto-14d64.firebaseapp.com`, que suele caer en spam. Con "Personalizar dominio", `noreply@frigorificolatrinidad.com.ar`: Firebase da unos registros TXT y CNAME para cargar en Cloudflare (los CNAME con la nube gris, "Solo DNS"). Puede haber un solo TXT que empiece con `v=spf1`: si ya existe uno, se juntan. Tarda hasta 24 horas.
   - **Confirmar el mail:** Firebase no deja cambiar ese mensaje con su correo propio. `correos/confirmar-mail.html` queda listo para usarlo si se configura un SMTP.

## Pruebas
`npm run test:cuentas` (de punta a punta, en el emulador), `npm run test:reglas`, `npm test` en `functions`. Pantalla con datos de mentira: `npm run demo` y abrir `cuentas.html`. En la página: `npm run dev` y `/cuenta?demo=vinculada` (o `pendiente`, `nueva`, `login`, `bloqueada`).
- Ventana del comprobante con datos de mentira: `npm run demo` y abrir `cuentas.html?comprobante` o `cuentas.html?comprobante=sin-cuenta`.
