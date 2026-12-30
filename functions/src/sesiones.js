// Las sesiones abiertas del equipo: `equipo_sesiones/{uid}_{hora del ingreso}`. Las abre aparatoRegistrar (aparatos.js) y las
// miran las reglas (reglas/*.plantilla) y permisosDe (equipo.js). La hora del ingreso viene firmada por Google y no cambia
// mientras dure la sesión, así que cerrar una no toca las demás.
import { db } from './datos.js';

export const idSesion = ({ uid, token }) => `${uid}_${token.auth_time}`;

export const sesionAbierta = async (auth) => (await db.collection('equipo_sesiones').doc(idSesion(auth)).get()).data()?.abierta === true;

/** Cierra todas las que devuelve la consulta. */
export const cerrarSesiones = async (consulta) => {
  const { docs } = await consulta.get();
  for (let i = 0; i < docs.length; i += 400) {
    const lote = db.batch();
    docs.slice(i, i + 400).forEach((d) => lote.update(d.ref, { abierta: false }));
    await lote.commit();
  }
};
