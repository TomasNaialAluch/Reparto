// Envío de mails y su estética, en un solo lugar. Lo usa el aviso de aparato nuevo (aparatos.js).
// El mail de "Olvidé mi clave" de los clientes lo manda Firebase, desde el dominio propio y con el mismo diseño.
//
// Un solo secreto, CORREO_SMTP: "casilla@gmail.com|clave de aplicación". Nunca va al repositorio.
// Con "sin-configurar" (o mal escrito) no se manda nada y queda anotado.
import { defineSecret } from 'firebase-functions/params';
import nodemailer from 'nodemailer';

export const CORREO_SMTP = defineSecret('CORREO_SMTP');
const ESPERA_MS = 6000;

/** "casilla|clave" -> { usuario, clave }, o null si no está configurado. La clave de Gmail se copia con espacios: se sacan. */
export const leerCasilla = (secreto) => {
  const [usuario = '', ...resto] = String(secreto || '').trim().split('|');
  const clave = resto.join('|').replace(/\s+/g, '');
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usuario.trim()) && clave ? { usuario: usuario.trim(), clave } : null;
};

/** Corriendo en una compu contra los emuladores no sale ningún mail. */
export const enEmulador = () => process.env.FUNCTIONS_EMULATOR === 'true' || !!process.env.FIRESTORE_EMULATOR_HOST;

const crearSmtp = ({ usuario, clave }) => nodemailer.createTransport({
  host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: usuario, pass: clave },
  connectionTimeout: ESPERA_MS, greetingTimeout: ESPERA_MS, socketTimeout: ESPERA_MS,
});

/** Manda un mail. Devuelve 'enviado', 'emulador' o 'sin-configurar'. Tira error si la casilla lo rechaza. */
export const enviarCorreo = async ({ para, asunto, html, texto }, { secreto, emulador = enEmulador(), crear = crearSmtp } = {}) => {
  if (emulador) return 'emulador';
  const casilla = leerCasilla(secreto ?? CORREO_SMTP.value());
  if (!casilla || !para?.length) return 'sin-configurar';
  await crear(casilla).sendMail({ from: { name: 'Frigorífico La Trinidad', address: casilla.usuario }, to: para, subject: asunto, html, text: texto });
  return 'enviado';
};

const e = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETRA = 'font-family:Arial,Helvetica,sans-serif;';
const parrafo = (t) => `<p style="margin:0 0 18px;${LETRA}font-size:19px;line-height:28px;color:#202325;">${e(t)}</p>`;

/**
 * El diseño de los mails de La Trinidad. Todo lo que entra es texto (se escapa), nunca HTML.
 * { titulo, resumen, parrafos: [], datos: [[nombre, valor]], despues: [], boton: { texto, link }, nota } -> { html, texto }
 */
export const plantillaCorreo = ({ titulo, resumen = '', parrafos = [], datos = [], despues = [], boton, nota }) => {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(titulo)}</title></head><body style="margin:0;padding:0;background-color:#f3f1ec;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(resumen)}</div>
<table role="presentation" lang="es" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3f1ec" style="background-color:#f3f1ec;"><tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;border:1px solid #d8d5cd;">
<tr><td align="center" bgcolor="#202325" style="background-color:#202325;color:#ffffff;${LETRA}font-size:22px;font-weight:bold;"><img src="https://frigorificolatrinidad.com.ar/logo-mail.png" width="200" alt="Frigorífico La Trinidad" style="display:block;width:200px;max-width:100%;height:auto;border:0;color:#ffffff;"></td></tr>
<tr><td bgcolor="#ffffff" style="background-color:#ffffff;padding:28px 22px 10px;">
<h1 style="margin:0 0 16px;${LETRA}font-size:27px;line-height:33px;font-weight:bold;color:#202325;">${e(titulo)}</h1>
${parrafos.map(parrafo).join('\n')}
${datos.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;border-top:1px solid #d8d5cd;">
${datos.map(([n, v]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #d8d5cd;${LETRA}color:#202325;"><span style="font-size:16px;line-height:22px;color:#4a5a60;">${e(n)}</span><br><strong style="font-size:19px;line-height:26px;">${e(v)}</strong></td></tr>`).join('\n')}
</table>` : ''}
${despues.map(parrafo).join('\n')}
${boton ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#202325" style="background-color:#202325;border-radius:4px;"><a href="${e(boton.link)}" style="display:block;padding:20px 16px;${LETRA}font-size:21px;line-height:26px;font-weight:bold;color:#ffffff;text-decoration:none;">${e(boton.texto)}</a></td></tr></table>` : ''}
${nota ? `<p style="margin:20px 0 18px;${LETRA}font-size:17px;line-height:25px;color:#4a5a60;">${e(nota)}</p>` : ''}
</td></tr>
<tr><td bgcolor="#e8e5de" style="background-color:#e8e5de;padding:18px 22px;${LETRA}font-size:16px;line-height:24px;color:#202325;"><strong>Frigorífico “La Trinidad”</strong><br>José E. Rodó 6341, Ciudad de Buenos Aires</td></tr>
</table></td></tr></table></body></html>`;
  const texto = [titulo, ...parrafos, datos.map(([n, v]) => `${n}: ${v}`).join('\n'), ...despues, boton && `${boton.texto}: ${boton.link}`, nota]
    .filter(Boolean).join('\n\n');
  return { html, texto };
};
