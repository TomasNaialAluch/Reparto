// Anota este ingreso en el servidor (functions/src/aparatos.js). Sin eso, la base no contesta nada.
// Lo usa FirebaseContext, en Mi Reparto y en la parte del equipo de La Trinidad.
import { doc, onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase/config';

const registrar = httpsCallable(functions, 'aparatoRegistrar', { timeout: 30000 });
const CODIGO = 'lt_aparato';
const HECHO = 'lt_aparato_sesion';
const REFRESCAR_MS = 6 * 3600_000; // cada cuánto se actualiza "último uso"

// Si el navegador no deja guardar, vale mientras la página esté abierta.
const memoria = {};
const leer = (k) => { try { return localStorage.getItem(k) ?? memoria[k] ?? null; } catch { return memoria[k] ?? null; } };
const guardar = (k, v) => { memoria[k] = v; try { localStorage.setItem(k, v); } catch { /* queda en memoria */ } };

const codigoDelAparato = () => {
  let c = leer(CODIGO);
  if (!c || !/^[a-f0-9]{32}$/.test(c)) {
    c = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');
    guardar(CODIGO, c);
  }
  return c;
};

export const idDeSesion = async (user) => `${user.uid}_${(await user.getIdTokenResult()).claims.auth_time}`;

/** ¿Este ingreso ya se anotó desde acá? { hecho, viejo } */
export const estadoDelRegistro = (sesion) => {
  const [id, cuando] = (leer(HECHO) || '').split('|');
  return { hecho: id === sesion, viejo: Date.now() - Number(cuando || 0) > REFRESCAR_MS };
};

/** El nombre de este aparato en la lista de "Equipo y accesos", para no cerrarlo sin querer. */
export const esteAparato = () => (leer(HECHO) || '').split('|')[2] || '';

const pedidos = {}; // una sola vez por ingreso, aunque se pida dos veces a la vez
/** 'bien', 'cerrada' (un gerente cerró esta sesión), 'rechazado' (no es del equipo) o 'fallo' (no contestó). */
export const registrarAparato = (sesion, app) => {
  pedidos[sesion] ||= registrar({ codigo: codigoDelAparato(), app })
    .then(({ data }) => { guardar(HECHO, `${sesion}|${Date.now()}|${data?.aparato || ''}`); return 'bien'; })
    .catch((e) => (e?.details?.cerrada ? 'cerrada' : e?.code === 'functions/permission-denied' ? 'rechazado' : 'fallo'))
    .finally(() => { delete pedidos[sesion]; });
  return pedidos[sesion];
};

/** Sigue esta sesión: `alAbrir` apenas el servidor la anota (sin esperar a que salga el mail) y `alCerrar` si un gerente la cierra. */
export const seguirSesion = (sesion, { alAbrir, alCerrar }) => onSnapshot(doc(db, 'equipo_sesiones', sesion), (d) => {
  const abierta = d.data()?.abierta;
  if (abierta === true) alAbrir(); else if (abierta === false) alCerrar();
}, () => {});
