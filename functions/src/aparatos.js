// Aparatos desde donde entra el equipo: se registran, los gerentes reciben un mail la primera vez y pueden cerrar la sesión.
//
// Por qué no se puede saltear: cada ingreso tiene que anotarse acá (`equipo_sesiones/{uid}_{hora del ingreso}`) y tanto las
// reglas de la base como las funciones rechazan a quien no lo hizo. Esas colecciones las escribe solo el servidor.
// El aparato se reconoce por un código al azar guardado en el navegador; acá se guarda resumido, así nadie lo puede copiar
// de la base. Sin ese código (navegador nuevo, datos borrados) figura como nuevo.
import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { logger } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './datos.js';
import { CORREO_SMTP, enEmulador, enviarCorreo, plantillaCorreo } from './correo.js';
import { exigirGerente, GERENTES, permisosDe } from './equipo.js';
import { cerrarSesiones, idSesion } from './sesiones.js';

const APARATOS = 'equipo_aparatos';
const DIA_MS = 86_400_000;
const POR_PAGINA = 10;
const MAX_FILTRADOS = 300;
const MAX_INTENTOS = 5;
const PAGINA = 'https://mireparto.web.app/equipo';

/** "Chrome en Windows". Lo dice el navegador: es orientativo. */
export const describirAparato = (ua = '') => {
  const sistema = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'celular Android' : 'tablet Android')
    : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  const navegador = /Edg/.test(ua) ? 'Edge' : /OPR|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Internet de Samsung' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return navegador && sistema ? `${navegador} en ${sistema}` : sistema || navegador || 'No se pudo reconocer';
};

const privada = (ip) => /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80)/i.test(ip);
/** La dirección de la conexión. Vale la última: la agrega Google; las anteriores las puede inventar quien llama. */
export const ipDe = (req) => {
  const ultima = String(req?.headers?.['x-forwarded-for'] || '').split(',').at(-1).trim().replace(/^::ffff:/, '');
  return isIP(ultima) && !privada(ultima) ? ultima : '';
};

/** Zona aproximada de una conexión. Se manda solo la dirección IP, sin nombre ni cuenta. Si no contestan, ''. */
export const ubicar = async (ip, { pedir = fetch } = {}) => {
  if (!ip) return '';
  const servicios = [
    [`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,city,region,country&lang=es`, (d) => d.success && [d.city, d.region, d.country]],
    [`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, (d) => [d.city, d.region, d.country]],
  ];
  for (const [url, leer] of servicios) {
    try {
      const r = await pedir(url, { signal: AbortSignal.timeout(2000) });
      const partes = r.ok && leer(await r.json());
      const texto = [...new Set((partes || []).filter((p) => p && typeof p === 'string'))].join(', ').slice(0, 120);
      if (texto) return texto;
    } catch { /* se prueba con el otro */ }
  }
  return '';
};

export const fechaHora = (ms) => `${new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(new Date(ms))} h`;
const cuentaVisible = (mail) => mail.replace(/@equipo\.latrinidad\.invalid$/, '');

/** El mail del aviso. El botón solo abre la lista: para cerrar una sesión hay que entrar y confirmarlo ahí. */
export const armarAviso = ({ id, mail, nombre, aparato, app, lugar, ip, desde }) => ({
  asunto: `Aparato nuevo: entró ${nombre || cuentaVisible(mail)}`.replace(/\s+/g, ' '),
  ...plantillaCorreo({
    titulo: 'Entraron desde un aparato nuevo',
    resumen: `${nombre || cuentaVisible(mail)}, ${aparato}, ${fechaHora(desde)}`,
    parrafos: ['Es la primera vez que esta cuenta entra desde ahí.'],
    datos: [
      ['Persona', nombre || cuentaVisible(mail)],
      ...(nombre && nombre !== cuentaVisible(mail) ? [['Cuenta', cuentaVisible(mail)]] : []),
      ['Aparato', aparato],
      ['Cuándo', fechaHora(desde)],
      ['Dónde entró', app],
      ['Zona aproximada', lugar || 'No se pudo saber'],
      ...(ip ? [['Conexión', ip]] : []),
    ],
    despues: ['Si lo reconocés, no hagas nada. Si no, abrí la lista y cerrá esa sesión.'],
    boton: { texto: 'Ver los aparatos', link: `${PAGINA}?aparato=${encodeURIComponent(id)}` },
    nota: 'La zona sale de la conexión a internet y puede marcar otra ciudad. Un navegador al que le borraron los datos también figura como nuevo.',
  }),
});

/** Manda el aviso y anota cómo salió. Nunca tira error: la persona entra igual. */
export const avisar = async (id, datos, { enviar = enviarCorreo } = {}) => {
  const ref = db.collection(APARATOS).doc(id);
  let estado;
  try { estado = await enviar({ para: GERENTES, ...armarAviso({ id, ...datos }) }); } catch (error) {
    logger.error('aparatos: no salió el mail', { codigo: error?.code || null, mensaje: String(error?.message || '').slice(0, 200) });
    estado = 'fallo';
  }
  await ref.update({ aviso: estado, avisoIntentos: FieldValue.increment(1), avisoEn: Date.now() }).catch((error) => logger.error('aparatos: no se anotó el aviso', { mensaje: error?.message }));
};

/** Los avisos que no salieron se vuelven a intentar cuando entra alguien. */
const reintentar = async (menos) => {
  const snap = await db.collection(APARATOS).where('aviso', 'in', ['fallo', 'sin-configurar']).limit(20).get();
  const listos = snap.docs.filter((d) => {
    const a = d.data();
    return d.id !== menos && a.desde > Date.now() - 7 * DIA_MS && (a.avisoIntentos || 0) < MAX_INTENTOS && Date.now() - (a.avisoEn || 0) > 10 * 60_000;
  }).slice(0, 2);
  await Promise.all(listos.map((d) => avisar(d.id, d.data())));
};

const idAparato = (mail, codigo) => createHash('sha256').update(`${mail}|${codigo}`).digest('hex').slice(0, 40);

/** La página lo llama al ingresar. Abre la sesión y, si el aparato es nuevo para esa cuenta, avisa a los gerentes. */
export const aparatoRegistrar = onCall({ maxInstances: 5, timeoutSeconds: 60, secrets: [CORREO_SMTP] }, async (request) => {
  const { mail } = await permisosDe(request, { sinRegistrar: true });
  const codigo = String(request.data?.codigo || '');
  if (!/^[a-f0-9-]{32,64}$/.test(codigo)) throw new HttpsError('invalid-argument', 'No se pudo reconocer este aparato.');
  const { uid, token } = request.auth;
  const id = idAparato(mail, codigo);
  const ref = db.collection(APARATOS).doc(id);
  const refSesion = db.collection('equipo_sesiones').doc(idSesion(request.auth));
  const ahora = Date.now();
  const aparato = describirAparato(String(request.rawRequest?.headers?.['user-agent'] || ''));
  const ip = ipDe(request.rawRequest);
  const app = request.data?.app === 'trinidad' ? 'La Trinidad, en el celular' : 'Mi Reparto';
  const ficha = (await db.collection('equipo').doc(mail).get()).data();
  const nombre = String(ficha?.nombre || token.name || '').slice(0, 60);

  const nuevo = await db.runTransaction(async (t) => {
    const [s, a] = await Promise.all([t.get(refSesion), t.get(ref)]);
    if (s.exists && s.data().abierta !== true) throw new HttpsError('permission-denied', 'Un gerente cerró esta sesión.', { cerrada: true });
    t.set(refSesion, { uid, mail, abierta: true, aparatos: FieldValue.arrayUnion(id), desde: s.data()?.desde || ahora }, { merge: true });
    const datos = { mail, nombre, aparato, app, ip, ultima: ahora, estado: 'abierto' };
    if (a.exists && a.data().estado === 'abierto') { t.update(ref, datos); return null; }
    // Nuevo, o cerrado por un gerente y vuelto a abrir: se avisa.
    const alta = { ...datos, lugar: '', desde: ahora, aviso: 'pendiente', avisoIntentos: 0, avisoEn: 0 };
    t.set(ref, { ...alta, veces: FieldValue.increment(1) }, { merge: true });
    return { ...alta, reabierto: a.exists };
  });

  if (nuevo) {
    nuevo.lugar = await ubicar(enEmulador() ? '' : ip);
    if (nuevo.lugar) await ref.update({ lugar: nuevo.lugar });
    // Quien navega de incógnito aparece como nuevo cada vez: con la misma cuenta, el mismo tipo de aparato y la misma
    // conexión se avisa una vez por día. Queda anotado igual. Si un gerente la había cerrado, se avisa siempre.
    const repetido = !nuevo.reabierto && ip && (await db.collection(APARATOS).where('mail', '==', mail).where('ip', '==', ip).limit(50).get())
      .docs.some((d) => { const x = d.data(); return d.id !== id && x.aparato === aparato && x.aviso === 'enviado' && x.estado === 'abierto' && x.desde > ahora - DIA_MS; });
    if (repetido) await ref.update({ aviso: 'repetido' });
    else await avisar(id, nuevo);
  }
  await reintentar(id).catch((error) => logger.error('aparatos: reintento', { mensaje: error?.message }));
  return { aparato: id };
});

/** Para "Equipo y accesos": de a 10, con filtros. Sin filtros lee solo esa página. */
export const equipoAparatos = onCall({ maxInstances: 3 }, async (request) => {
  await exigirGerente(request);
  const { mail = '', estado = '', q = '', cursor = null, id = '' } = request.data || {};
  const mostrar = (d) => {
    const a = d.data();
    return { id: d.id, mail: a.mail, nombre: a.nombre, aparato: a.aparato, app: a.app, lugar: a.lugar, desde: a.desde, ultima: a.ultima, estado: a.estado, aviso: a.aviso, cerradoPor: a.cerradoPor || null };
  };
  const col = db.collection(APARATOS);
  if (id) {
    const d = /^[a-f0-9]{40}$/.test(id) && await col.doc(id).get();
    return { items: d?.exists ? [mostrar(d)] : [], siguiente: null, gerentes: GERENTES };
  }
  const texto = String(q).trim().toLowerCase().slice(0, 60);
  const desde = Number(cursor?.ultima);
  const seguir = cursor && Number.isFinite(desde) && /^[a-f0-9]{40}$/.test(cursor.id);
  let items;
  if (!mail && !estado && !texto) {
    let consulta = col.orderBy('ultima', 'desc').orderBy('__name__', 'desc');
    if (seguir) consulta = consulta.startAfter(desde, cursor.id);
    items = (await consulta.limit(POR_PAGINA + 1).get()).docs.map(mostrar);
  } else {
    const snap = await (mail ? col.where('mail', '==', String(mail)) : col.orderBy('ultima', 'desc')).limit(MAX_FILTRADOS).get();
    items = snap.docs.map(mostrar)
      .filter((a) => (!estado || a.estado === estado) && (!texto || `${a.nombre} ${a.mail} ${a.aparato} ${a.lugar}`.toLowerCase().includes(texto)))
      .sort((a, b) => b.ultima - a.ultima || (a.id < b.id ? 1 : -1))
      .filter((a) => !seguir || a.ultima < desde || (a.ultima === desde && a.id < cursor.id));
  }
  const pagina = items.slice(0, POR_PAGINA);
  const ultimo = pagina.at(-1);
  return { items: pagina, siguiente: items.length > POR_PAGINA ? { ultima: ultimo.ultima, id: ultimo.id } : null, gerentes: GERENTES };
});

/** Cierra la sesión de un aparato. Si después vuelven a entrar desde ahí con la clave, llega otro aviso. */
export const equipoCerrarAparato = onCall({ maxInstances: 3 }, async (request) => {
  const por = await exigirGerente(request);
  const id = String(request.data?.id || '');
  if (!/^[a-f0-9]{40}$/.test(id)) throw new HttpsError('invalid-argument', 'Falta el aparato.');
  const ref = db.collection(APARATOS).doc(id);
  if (!(await ref.get()).exists) throw new HttpsError('not-found', 'Ese aparato ya no está en la lista.');
  await ref.update({ estado: 'cerrado', cerradoPor: por, cerradoEn: Date.now() });
  await cerrarSesiones(db.collection('equipo_sesiones').where('aparatos', 'array-contains', id));
  return { ok: true };
});
