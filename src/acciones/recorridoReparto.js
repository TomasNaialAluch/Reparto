// Arma y guarda el recorrido de un reparto de Pedidos (qué se guarda: src/utils/recorridoReparto.js).
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { CLAVE_MAPS, calcularRecorrido } from '../utils/cargarGoogleMaps';
import { configMapa } from '../utils/mapaReparto';
import { armarRecorrido } from '../utils/recorridoReparto';
import { leerUno } from './lecturas';

const MAX_GOOGLE = 25; // paradas que Google ordena en un pedido

/** `fichaDe(pedido)`: la ficha del cliente. Si no viene, se leen de la base solo las de estos pedidos. */
export const guardarRecorrido = async ({ repartoId, pedidos, fichaDe }) => {
  let buscar = fichaDe;
  if (!buscar) {
    const ids = [...new Set(pedidos.map((p) => p.clienteId).filter(Boolean))];
    const fichas = new Map(await Promise.all(ids.map(async (id) => [id, await leerUno('contactos', id)])));
    buscar = (p) => fichas.get(p.clienteId) || null;
  }
  const { deposito } = configMapa(await leerUno('pedidos_config', 'mapa_reparto'));
  const ordenar = CLAVE_MAPS ? async (puntos) => {
    if (puntos.length > MAX_GOOGLE) return null;
    const r = await calcularRecorrido(deposito, puntos, { optimizar: true });
    return r && r.orden.map((i) => puntos[i]);
  } : undefined;
  const recorrido = await armarRecorrido({ pedidos, fichaDe: buscar, deposito, ordenar });
  await updateDoc(doc(db, 'pedidos_repartos', repartoId), { recorrido, updatedAt: serverTimestamp() });
  return recorrido;
};
