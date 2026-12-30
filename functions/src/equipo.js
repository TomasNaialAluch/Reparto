// Manejo del equipo sin Google: solo un gerente crea personas, les cambia la clave y las bloquea.
// La persona entra con usuario + clave (Firebase Auth) y sus permisos están en la ficha `equipo/{mail}`,
// que mira la base en cada pedido (reglas/firestore.plantilla). Acá se arma la cuenta y la ficha juntas.
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
import { db } from './datos.js';
import { cerrarSesiones, sesionAbierta } from './sesiones.js';

// functions/src/gerentes.json lo arma `npm run reglas` (los mails no están en GitHub). Si falta, no hay gerentes de Google.
const leerGerentes = () => {
  try { return JSON.parse(readFileSync(new URL('./gerentes.json', import.meta.url), 'utf8')).correos; } catch { return []; }
};
export const GERENTES = leerGerentes();
export const PERMISOS = ['gerente', 'facturar', 'kilos', 'reparto', 'chofer'];
// Los usuarios sin mail real: "juan" -> juan@equipo.latrinidad.invalid. ".invalid" está reservado (RFC 2606): nadie puede
// registrarlo ni recibir ahí un "olvidé mi clave". Es el mismo que usa la página (src/utils/usuarioEquipo.js).
export const DOMINIO = 'equipo.latrinidad.invalid';
const MIN_CLAVE = 8;

/** "Juan" o "juan@mail.com" -> mail en minúsculas con el que se guarda la ficha. */
export const mailDeUsuario = (texto) => {
  const t = String(texto || '').trim().toLowerCase();
  if (!t) throw new HttpsError('invalid-argument', 'Falta el usuario.');
  if (t.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) throw new HttpsError('invalid-argument', 'Ese mail no es válido.');
    return t;
  }
  if (!/^[a-z0-9._-]{3,30}$/.test(t)) throw new HttpsError('invalid-argument', 'El usuario va con letras, números, punto o guion (3 a 30).');
  return `${t}@${DOMINIO}`;
};

const horaAMin = (h) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(h || ''));
  if (!m || +m[1] > 24 || +m[2] > 59) throw new HttpsError('invalid-argument', 'La hora tiene que ser como 08:00.');
  return +m[1] * 60 + +m[2];
};

/** { desde:'08:00', hasta:'20:00', dias:[1..6] } -> lo que guarda la base, o null si no hay horario. */
export const armarHorario = (h) => {
  if (!h) return null;
  const desdeMin = horaAMin(h.desde);
  const hastaMin = horaAMin(h.hasta);
  const dias = [...new Set((h.dias || []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (hastaMin <= desdeMin) throw new HttpsError('invalid-argument', 'La hora de salida tiene que ser después de la de entrada.');
  if (!dias.length) throw new HttpsError('invalid-argument', 'Elegí al menos un día.');
  return { desdeMin, hastaMin, dias };
};

export const validarPermisos = (permisos) => {
  const lista = [...new Set(permisos || [])];
  if (!lista.length || lista.some((p) => !PERMISOS.includes(p))) throw new HttpsError('invalid-argument', 'Permisos no válidos.');
  return lista;
};

const validarClave = (clave) => {
  if (String(clave || '').length < MIN_CLAVE) throw new HttpsError('invalid-argument', `La clave tiene que tener al menos ${MIN_CLAVE} caracteres.`);
};

/** ¿Está dentro de su horario? Misma cuenta que `enHorario` en reglas/firestore.plantilla (Argentina, UTC-3 fijo). */
export const enHorario = (horario, ahora = Date.now()) => {
  if (!horario) return true;
  const local = ahora - 3 * 3600_000;
  const minutos = (local % 86_400_000) / 60_000;
  const dia = (Math.floor(local / 86_400_000) + 4) % 7; // 0 = domingo
  return minutos >= horario.desdeMin && minutos < horario.hastaMin && (horario.dias || []).includes(dia);
};

/**
 * Quién es y qué puede: { mail, permisos }. Un gerente de Google de la lista tiene ['gerente']; los demás, lo que diga su
 * ficha si está activa y dentro de su horario. Sin permisos no pasa nadie.
 * El ingreso tiene que estar anotado y abierto (aparatos.js); `sinRegistrar` es solo para saber quién es antes de eso.
 */
export const permisosDe = async (request, { lista = GERENTES, leerFicha, leerSesion = sesionAbierta, sinRegistrar = false, ahora, mensaje = 'No tenés permiso para hacer esto.' } = {}) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Tenés que iniciar sesión.');
  const { email, email_verified: verificado, firebase } = request.auth.token;
  const mail = String(email || '').toLowerCase();
  if (!mail || !verificado) throw new HttpsError('permission-denied', mensaje);
  const conSesion = async () => {
    if (!sinRegistrar && !(await leerSesion(request.auth))) throw new HttpsError('permission-denied', 'Volvé a cargar la página para seguir.');
  };
  if (firebase?.sign_in_provider === 'google.com' && lista.includes(mail)) {
    await conSesion();
    return { mail, permisos: ['gerente'] };
  }
  const ficha = await (leerFicha || ((m) => db.collection('equipo').doc(m).get().then((d) => (d.exists ? d.data() : null))))(mail);
  const permisos = (ficha?.permisos || []).filter((p) => PERMISOS.includes(p));
  if (ficha?.activo !== true || !permisos.length) throw new HttpsError('permission-denied', mensaje);
  await conSesion();
  return { mail, permisos, horario: ficha.horario || null, enHorario: enHorario(ficha.horario, ahora) };
};

/** Un gerente (de Google de la lista o con ficha), o una persona activa, en su horario, que tenga `permiso`. Devuelve su mail. */
export const exigirPermiso = async (request, permiso, opciones = {}) => {
  const { mensaje = 'No tenés permiso para hacer esto.' } = opciones;
  const { mail, permisos, enHorario: aHora } = await permisosDe(request, opciones);
  if (!['gerente', permiso].some((p) => permisos.includes(p))) throw new HttpsError('permission-denied', mensaje);
  if (aHora === false) throw new HttpsError('permission-denied', 'Estás fuera de tu horario.');
  return mail;
};

/** Solo un gerente de Google de la lista, o una persona con permiso "gerente" y activa. */
export const exigirGerente = (request, opciones = {}) => exigirPermiso(request, 'gerente', { ...opciones, mensaje: 'Solo un gerente puede hacer esto.' });

const ficha = (mail) => db.collection('equipo').doc(mail);

export const equipoCrear = onCall({ maxInstances: 3 }, async (request) => {
  const por = await exigirGerente(request);
  const { usuario, nombre, clave, permisos, horario } = request.data || {};
  const mail = mailDeUsuario(usuario);
  const datos = { nombre: String(nombre || '').trim().slice(0, 60) || mail, permisos: validarPermisos(permisos), horario: armarHorario(horario) };
  validarClave(clave);
  if (GERENTES.includes(mail)) throw new HttpsError('invalid-argument', 'Ese mail ya es de un gerente.');
  try {
    await getAuth().createUser({ email: mail, password: clave, emailVerified: true, displayName: datos.nombre });
  } catch (e) {
    if (e.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'Ya hay una persona con ese usuario.');
    throw new HttpsError('internal', 'No se pudo crear la cuenta.');
  }
  await ficha(mail).set({ ...datos, activo: true, creadoPor: por, creadoEn: FieldValue.serverTimestamp() });
  return { mail };
});

export const equipoActualizar = onCall({ maxInstances: 3 }, async (request) => {
  await exigirGerente(request);
  const { mail: m, nombre, permisos, horario, activo, clave } = request.data || {};
  const mail = mailDeUsuario(m);
  const doc = await ficha(mail).get();
  if (!doc.exists) throw new HttpsError('not-found', 'No existe esa persona.');
  const cambios = {};
  if (nombre !== undefined) cambios.nombre = String(nombre).trim().slice(0, 60);
  if (permisos !== undefined) cambios.permisos = validarPermisos(permisos);
  if (horario !== undefined) cambios.horario = armarHorario(horario);
  if (activo !== undefined) cambios.activo = !!activo;
  const usuario = await getAuth().getUserByEmail(mail);
  const authCambios = {};
  if (clave) { validarClave(clave); authCambios.password = clave; }
  if (activo !== undefined) authCambios.disabled = !activo; // bloqueada: ni siquiera puede iniciar sesión
  if (Object.keys(authCambios).length) await getAuth().updateUser(usuario.uid, authCambios);
  // Al bloquear o cambiar la clave se cierran las sesiones abiertas.
  if (clave || activo === false) {
    await getAuth().revokeRefreshTokens(usuario.uid);
    await cerrarSesiones(db.collection('equipo_sesiones').where('mail', '==', mail).where('abierta', '==', true));
  }
  if (Object.keys(cambios).length) await ficha(mail).update(cambios);
  return { mail };
});
