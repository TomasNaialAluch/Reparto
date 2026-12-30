// Zonas de reparto, ajustes del mapa y recorridos.
// Recorridos (`pedidos_recorridos`): `semana-{1..6}` el fijo de cada día, `especial-{fecha}` uno puntual, `{fecha}` lo de
// solo esa semana, y `uniones` los días que comparten recorrido ({ día: día que guarda las paradas }).
import {
  addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';

// El polígono va como texto GeoJSON: Firestore no admite listas dentro de listas.
export const crearZona = (datos) => addDoc(collection(db, 'pedidos_zonas'), {
  nombre: 'Zona nueva', color: '#6A8899', dias: [], activa: true, ...datos, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
});
export const cambiarZona = (id, cambios) => updateDoc(doc(db, 'pedidos_zonas', id), { ...cambios, updatedAt: serverTimestamp() });
export const borrarZona = (id) => deleteDoc(doc(db, 'pedidos_zonas', id));
export const guardarMapa = (cambios) => setDoc(doc(db, 'pedidos_config', 'mapa_reparto'), { ...cambios, updatedAt: serverTimestamp() }, { merge: true });
/** Qué localidades se reparten cada día: { 1: 'Morón, Ituzaingó' }. El bot lo usa para contestar. */
export const guardarDias = (dias) => setDoc(doc(db, 'pedidos_config', 'zonas_reparto'), { dias, updatedAt: serverTimestamp() });

const docUniones = () => doc(db, 'pedidos_recorridos', 'uniones');
const docSemana = (d) => doc(db, 'pedidos_recorridos', `semana-${d}`);
export const nuevoIdParada = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Guarda lo que se le pasa en un recorrido, sin tocar el resto. */
export const escribirRecorrido = (ruta, datos) => setDoc(doc(db, 'pedidos_recorridos', ruta), { ...datos, updatedAt: serverTimestamp() }, { merge: true });
const leerParadas = async (d) => (await getDoc(docSemana(d))).data()?.paradas || [];
const grabarParadas = (d, paradas) => escribirRecorrido(`semana-${d}`, { paradas, dia: Number(d) });
const grabarUniones = (dias) => setDoc(docUniones(), { dias, updatedAt: serverTimestamp() });

/** `mapa`: las uniones como están ahora. */
export const unirDias = async (mapa, dia, con) => {
  const h = Number(mapa[con] ?? con);
  const nuevo = { ...mapa, [h]: String(h) };
  Object.keys(nuevo).forEach((k) => { if (Number(nuevo[k]) === Number(dia)) nuevo[k] = String(h); });
  nuevo[dia] = String(h);
  await grabarUniones(nuevo);
};
export const separarDia = async (mapa, dia) => {
  const h = Number(mapa[dia] ?? dia);
  const paradas = await leerParadas(h);
  const resto = Object.keys(mapa).filter((k) => Number(mapa[k]) === h && Number(k) !== Number(dia));
  await grabarParadas(dia, paradas); // cada uno se queda con su copia
  const nuevo = { ...mapa };
  delete nuevo[dia];
  if (resto.length <= 1) resto.forEach((k) => delete nuevo[k]);
  else if (Number(dia) === h) {
    const nh = String(Math.min(...resto.map(Number)));
    await grabarParadas(nh, paradas);
    resto.forEach((k) => { nuevo[k] = nh; });
  }
  await grabarUniones(nuevo);
};
export const copiarRecorrido = async (mapa, origen, destino) => {
  await grabarParadas(Number(mapa[destino] ?? destino), await leerParadas(Number(mapa[origen] ?? origen)));
};
