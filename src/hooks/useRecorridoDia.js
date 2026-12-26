// Dos clases de recorrido, siempre por separado:
//  - FIJO (modo 'fijo'): los repartos son días fijos de la semana, el recorrido de cada día vive en
// `pedidos_recorridos/semana-{1..6}` y se repite todas las semanas. Lo puntual de una fecha (un pedido
// que solo entra esa semana) vive en `pedidos_recorridos/{fecha}` como `paradas` extra, más `orden`
// con el orden de toda la lista de esa fecha. Los documentos por fecha que ya existían no se tocan.
//  - ESPECIAL (modo 'especial'): un recorrido para una fecha puntual (cualquier día, también domingo), en
//    `pedidos_recorridos/especial-{fecha}`. No toca ni reemplaza al fijo de ese día.
// Una parada: { id, tipo: 'cliente' | 'direccion' | 'barrio' | 'mapa', nombre, detalle, lat, lng }.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { usePedidos } from './usePedidos';
import { tienePunto } from '../utils/mapaReparto';

export const nuevoIdParada = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const escuchar = (ruta, alCambiar) => onSnapshot(
  doc(db, 'pedidos_recorridos', ruta),
  (s) => alCambiar(s.data() || {}),
  (e) => { console.error('Error en el recorrido:', e); alCambiar({}); }
);

/** Cuántas paradas tiene cada recorrido fijo (por día de la semana) y qué recorridos especiales hay. */
export const useResumenRecorridos = () => {
  const [docs, setDocs] = useState([]);
  useEffect(() => onSnapshot(collection(db, 'pedidos_recorridos'), (s) => setDocs(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => console.error('Error en los recorridos:', e)), []);
  return useMemo(() => {
    const fijos = {};
    const especiales = [];
    const uniones = docs.find((d) => d.id === 'uniones')?.dias || {};
    docs.forEach((d) => {
      const n = (d.paradas || []).length;
      if (d.id.startsWith('semana-')) fijos[Number(d.id.slice(7))] = n;
      else if (d.id.startsWith('especial-') && n > 0) especiales.push({ fecha: d.id.slice(9), paradas: n });
    });
    // Un día unido muestra las paradas del día que las guarda.
    Object.entries(uniones).forEach(([d, h]) => { fijos[Number(d)] = fijos[Number(h)] || 0; });
    return { fijos, uniones, especiales: especiales.sort((a, b) => a.fecha.localeCompare(b.fecha)) };
  }, [docs]);
};

// Días unidos (ej. martes y viernes): comparten un solo recorrido. `pedidos_recorridos/uniones` = { dias: { '2': '2', '5': '2' } }
// (día → día que guarda las paradas). Un día sin unir guarda las suyas en su propio `semana-{día}`.
const docUniones = doc(db, 'pedidos_recorridos', 'uniones');
const docSemana = (d) => doc(db, 'pedidos_recorridos', `semana-${d}`);
const leerParadas = async (d) => (await getDoc(docSemana(d))).data()?.paradas || [];
const grabarParadas = (d, paradas) => setDoc(docSemana(d), { paradas, dia: Number(d), updatedAt: serverTimestamp() }, { merge: true });
const grabarUniones = (dias) => setDoc(docUniones, { dias, updatedAt: serverTimestamp() });

export const useUniones = () => {
  const [dias, setDias] = useState(null);
  useEffect(() => onSnapshot(docUniones, (s) => setDias(s.data()?.dias || {}), (e) => { console.error('Error en las uniones:', e); setDias({}); }), []);
  const mapa = useMemo(() => dias || {}, [dias]);
  const guarda = (d) => Number(mapa[d] ?? d);
  const unir = useCallback(async (dia, con) => {
    const h = Number(mapa[con] ?? con);
    const nuevo = { ...mapa, [h]: String(h) };
    Object.keys(nuevo).forEach((k) => { if (Number(nuevo[k]) === Number(dia)) nuevo[k] = String(h); });
    nuevo[dia] = String(h);
    await grabarUniones(nuevo);
  }, [mapa]);
  const separar = useCallback(async (dia) => {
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
  }, [mapa]);
  const copiar = useCallback(async (origen, destino) => {
    await grabarParadas(Number(mapa[destino] ?? destino), await leerParadas(Number(mapa[origen] ?? origen)));
  }, [mapa]);
  return { dias: mapa, cargadas: dias !== null, guarda, unir, separar, copiar };
};

export const useRecorridoDia = ({ modo = 'fijo', dia, fecha, guardaEn }, contactos) => {
  const especial = modo === 'especial';
  const diaGuarda = guardaEn ?? dia;
  const ruta = especial ? `especial-${fecha}` : `semana-${diaGuarda}`;
  const diaSemana = especial ? new Date(`${fecha}T12:00:00`).getDay() : dia;
  const { pedidos } = usePedidos(fecha);
  const [semana, setSemana] = useState(null);
  const [puntual, setPuntual] = useState(null);

  useEffect(() => { setSemana(null); return escuchar(ruta, setSemana); }, [ruta]);
  useEffect(() => {
    if (especial) { setPuntual({}); return undefined; } // el especial no tiene "solo esta semana": todo es de esa fecha
    setPuntual(null);
    return escuchar(fecha, setPuntual);
  }, [fecha, especial]);

  const fijas = useMemo(() => (semana?.paradas || []).filter(tienePunto), [semana]);
  const extras = useMemo(() => (puntual?.paradas || []).filter(tienePunto), [puntual]);
  const cargando = semana === null || puntual === null;

  // Lista completa del día: las fijas y, al final, las de solo esta semana; si hay un orden guardado para la fecha, manda ese.
  const paradas = useMemo(() => {
    const todas = [...fijas.map((p) => ({ ...p, soloEstaSemana: false })), ...extras.map((p) => ({ ...p, soloEstaSemana: true }))];
    const orden = puntual?.orden;
    if (!orden?.length) return todas;
    const pos = (id) => { const i = orden.indexOf(id); return i < 0 ? 1e6 : i; };
    return [...todas].sort((a, b) => pos(a.id) - pos(b.id));
  }, [fijas, extras, puntual]);

  const escribir = useCallback((ruta, datos) => setDoc(doc(db, 'pedidos_recorridos', ruta), { ...datos, updatedAt: serverTimestamp() }, { merge: true }), []);
  const guardarFijas = useCallback((lista) => escribir(ruta, { paradas: lista, ...(especial ? { fecha } : { dia: diaGuarda }) }), [escribir, ruta, especial, fecha, diaGuarda]);
  const guardarExtras = useCallback((lista, orden) => escribir(fecha, { paradas: lista, fecha, ...(orden ? { orden } : null) }), [escribir, fecha]);

  // Clientes con pedido en esa fecha: los ubicados se pueden cargar; los otros se avisan.
  const delDia = useMemo(() => {
    const porId = new Map(contactos.map((c) => [c.id, c]));
    const vistos = new Set();
    const listos = [];
    const sinUbicar = [];
    pedidos.forEach((p) => {
      const c = p.clienteId ? porId.get(p.clienteId) : null;
      const clave = c?.id || `n:${p.cliente}`;
      if (vistos.has(clave)) return;
      vistos.add(clave);
      if (c && tienePunto(c.ubicacion)) listos.push({ id: c.id, tipo: 'cliente', nombre: c.nombre, detalle: c.direccion, lat: c.ubicacion.lat, lng: c.ubicacion.lng });
      else sinUbicar.push({ nombre: p.cliente || c?.nombre || 'Sin nombre', motivo: c ? (c.direccion ? 'dirección sin ubicar' : 'sin dirección') : 'no está vinculado a una ficha' });
    });
    return { listos, sinUbicar };
  }, [pedidos, contactos]);

  // Clientes fijos que reciben ese día de la semana (según su ficha) y ya tienen la dirección ubicada.
  const fijosDelDia = useMemo(() => contactos
    .filter((c) => c.esFijo && (c.diasFijo || []).includes(diaSemana) && tienePunto(c.ubicacion))
    .map((c) => ({ id: c.id, tipo: 'cliente', nombre: c.nombre, detalle: c.direccion, lat: c.ubicacion.lat, lng: c.ubicacion.lng })), [contactos, diaSemana]);

  const yaEsta = (id) => paradas.some((p) => p.id === id);
  const agregar = useCallback((parada, { soloEstaSemana = false } = {}) => {
    const nueva = { id: nuevoIdParada(), ...parada };
    return soloEstaSemana && !especial ? guardarExtras([...extras, nueva]) : guardarFijas([...fijas, nueva]);
  }, [extras, fijas, especial, guardarExtras, guardarFijas]);

  const quitar = useCallback((id) => (extras.some((p) => p.id === id)
    ? guardarExtras(extras.filter((p) => p.id !== id), (puntual?.orden || []).filter((x) => x !== id))
    : guardarFijas(fijas.filter((p) => p.id !== id))), [extras, fijas, puntual, guardarExtras, guardarFijas]);

  const ordenar = useCallback(async (ids) => {
    const porId = new Map([...fijas, ...extras].map((p) => [p.id, p]));
    await guardarFijas(ids.map((id) => porId.get(id)).filter((p) => p && fijas.some((f) => f.id === p.id)));
    if (!especial) await guardarExtras(extras, ids);
  }, [fijas, extras, especial, guardarFijas, guardarExtras]);

  const vaciar = useCallback(async () => { await guardarFijas([]); if (!especial) await guardarExtras([], []); }, [especial, guardarFijas, guardarExtras]);

  const cargarPedidosDelDia = useCallback(() => {
    const nuevas = delDia.listos.filter((p) => !yaEsta(p.id));
    if (!nuevas.length) return Promise.resolve();
    return especial ? guardarFijas([...fijas, ...nuevas]) : guardarExtras([...extras, ...nuevas]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delDia, extras, fijas, especial, paradas, guardarExtras, guardarFijas]);

  const cargarFijosDelDia = useCallback(() => {
    const nuevas = fijosDelDia.filter((p) => !yaEsta(p.id));
    return nuevas.length ? guardarFijas([...fijas, ...nuevas]) : Promise.resolve();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fijosDelDia, fijas, paradas, guardarFijas]);

  return {
    paradas, cargando, delDia, fijosDelDia, agregar, quitar, ordenar, vaciar, cargarPedidosDelDia, cargarFijosDelDia,
  };
};
