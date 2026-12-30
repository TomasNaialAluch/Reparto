// Pesadas de balanza (`pesadas`): un documento por camión / proveedor con el detalle de cada pesada individual.
import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, runTransaction, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { normalizarNombre } from '../utils/nombres';
import {
  diaDeFecha, diaParaMercaderia, estaResuelto, generarIdPesada, horaActual, redondearKg, totalesPesada,
} from '../utils/pesadas';

const COLECCION = 'pesadas';

/** Crea el documento de una pesada (un camión / proveedor). */
export const crearPesadaDoc = async ({ fecha, proveedor, proveedorId = null, remitoNumero = '' }) => {
  const nombre = String(proveedor || '').trim();
  if (!nombre) throw new Error('Falta el proveedor');
  const ref = await addDoc(collection(db, COLECCION), {
    fecha,
    dia: diaDeFecha(fecha),
    proveedor: nombre,
    proveedorId,
    remito: { numero: String(remitoNumero || '').trim() },
    pesadas: [],
    estado: 'abierta',
    creada: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

/** Arma una pesada individual. Guarda lo escrito (`texto`) y, si se reconoció, el corte del catálogo. */
export const armarItemPesada = ({ texto, corteId = null, corte = null, kg, match, candidatos = [] }) => {
  const item = {
    id: generarIdPesada('kg'),
    texto: String(texto || '').trim(),
    corteId,
    corte,
    kg: redondearKg(kg),
    hora: horaActual(),
    match: match || (corteId ? 'exacto' : 'nuevo'),
  };
  if (candidatos.length > 0) item.candidatos = candidatos;
  return item;
};

/** Agrega varias pesadas individuales de una vez (arrayUnion: no pisa lo que carguen otros a la vez). */
export const agregarItemsPesada = (pesadaId, items) =>
  updateDoc(doc(db, COLECCION, pesadaId), { pesadas: arrayUnion(...items), updatedAt: serverTimestamp() });

/** `item` es el objeto tal como está guardado (arrayRemove compara el valor completo). */
export const quitarKg = async (pesadaId, item) => {
  await updateDoc(doc(db, COLECCION, pesadaId), { pesadas: arrayRemove(item), updatedAt: serverTimestamp() });
};

/**
 * Aplica una decisión a TODAS las pesadas sin validar que tengan ese texto
 * (comparado normalizado). Dentro de una transacción para no pisar cargas simultáneas.
 */
export const resolverTexto = async (pesadaId, textoNorm, { corteId, corte }) => {
  const ref = doc(db, COLECCION, pesadaId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const actuales = snap.data().pesadas || [];
    const nuevas = actuales.map((it) => {
      if (estaResuelto(it)) return it;
      if (normalizarNombre(it.texto || it.corte) !== textoNorm) return it;
      const { candidatos: _descartado, ...resto } = it;
      return { ...resto, corteId, corte, match: 'validado' };
    });
    tx.update(ref, { pesadas: nuevas, updatedAt: serverTimestamp() });
  });
};

/** Lo que entra a Mercadería desde una pesada con todos los cortes resueltos. `precios`: { [nombre del corte]: $/kg }. */
export const entradaDesdePesada = (pesada, items, precios = {}) => {
  if (items.some((it) => !estaResuelto(it))) throw new Error('Quedan cortes sin resolver');
  return {
    id: generarIdPesada('ent'),
    dia: diaParaMercaderia(pesada.fecha),
    proveedor: pesada.proveedor,
    proveedorId: pesada.proveedorId || null,
    cortes: totalesPesada(items).cortes.map((c) => {
      const precio = Number(String(precios[c.corte] ?? '').replace(',', '.'));
      return { corte: c.corte, kg: c.kg, precioKg: precio > 0 ? precio : 0 };
    }),
  };
};

/** Marca la pesada como ya pasada a Mercadería y guarda el vínculo (entrada y semana). */
export const marcarIngresada = async (pesadaId, mercaderiaId, semanaId = null) => {
  await updateDoc(doc(db, COLECCION, pesadaId), {
    estado: 'ingresada',
    mercaderiaId,
    semanaId,
    ingresadaAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
};

/** Cambia el estado: 'abierta' | 'cerrada' | 'descartada'. */
export const cambiarEstado = async (pesadaId, estado) => {
  const cambios = { estado, updatedAt: serverTimestamp() };
  if (estado === 'descartada') cambios.descartadaAt = new Date().toISOString();
  if (estado === 'abierta') cambios.descartadaAt = null;
  await updateDoc(doc(db, COLECCION, pesadaId), cambios);
};

/** La entrada de Mercadería ya no existe: la pesada vuelve a poder ingresarse. */
export const habilitarReingreso = async (pesadaId) => {
  await updateDoc(doc(db, COLECCION, pesadaId), {
    estado: 'cerrada',
    mercaderiaId: null,
    semanaId: null,
    ingresadaAt: null,
    updatedAt: serverTimestamp(),
  });
};

/**
 * Guarda lo que dice el remito. Se pasa solo lo que cambia:
 *   { numero }, { totalKg }, { porCorte: { [corteNormalizado]: { corte, kg } } }
 */
export const guardarRemito = async (pesadaId, { numero, totalKg, porCorte }) => {
  const cambios = { updatedAt: serverTimestamp() };
  if (numero !== undefined) cambios['remito.numero'] = String(numero || '').trim();
  if (totalKg !== undefined) cambios['remito.totalKg'] = totalKg;
  if (porCorte !== undefined) cambios.remitoPorCorte = porCorte;
  await updateDoc(doc(db, COLECCION, pesadaId), cambios);
};

/** Solo para pesadas sin kg cargados (creadas por error). */
export const eliminarPesadaVacia = async (pesadaId) => { await deleteDoc(doc(db, COLECCION, pesadaId)); };
