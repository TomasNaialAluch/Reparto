// Los clientes para que el operario elija a quién le vende: solo id y nombre. Las fichas tienen precios y datos de contacto
// que en esa pantalla no hacen falta, así que no salen del servidor.
import { onCall } from 'firebase-functions/v2/https';
import { db } from './datos.js';
import { exigirPermiso } from './equipo.js';

/** De las fichas, los clientes activos ordenados por nombre: [{ id, nombre }]. */
export const soloNombres = (fichas) => fichas.filter((c) => c.activo !== false && c.roles?.cliente && c.nombre)
  .map(({ id, nombre }) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

const TTL_MS = 5 * 60_000;
let cache = { t: 0, clientes: null };

export const operarioClientes = onCall({ maxInstances: 3 }, async (request) => {
  await exigirPermiso(request, 'kilos');
  if (!cache.clientes || Date.now() - cache.t > TTL_MS) {
    const snap = await db.collection('contactos').select('nombre', 'activo', 'roles').get();
    cache = { t: Date.now(), clientes: soloNombres(snap.docs.map((d) => ({ id: d.id, ...d.data() }))) };
  }
  return { clientes: cache.clientes };
});
