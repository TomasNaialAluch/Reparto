// Tablas de precios tipo planilla (`tablas_precios`). `tabla` es el documento tal como está ahora.
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

const COLECCION = 'tablas_precios';
const cambiar = (id, cambios) => updateDoc(doc(db, COLECCION, id), { ...cambios, updatedAt: serverTimestamp() });

// Nota: Firestore no permite arrays anidados directamente (array de arrays),
// por eso cada fila se guarda como { valores: [...] } en vez de un array plano.

export const crearTabla = async (nombre) => {
  return (await addDoc(collection(db, COLECCION), {
    nombre: nombre.trim() || 'Nueva tabla',
    columnas: ['Columna 1', 'Columna 2'],
    filas: [{ valores: ['', ''] }],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })).id;
};

export const renombrarTabla = async (tablaId, nombre) => {
  return await cambiar(tablaId, { nombre });
};

export const agregarColumna = async (tabla, nombreColumna) => {
  const nombre = (nombreColumna || `Columna ${tabla.columnas.length + 1}`).trim();
  return await cambiar(tabla.id, {
    columnas: [...tabla.columnas, nombre],
    filas: tabla.filas.map(fila => ({ valores: [...fila.valores, ''] })),
  });
};

export const renombrarColumna = async (tabla, colIdx, nombre) => {
  const nuevasColumnas = [...tabla.columnas];
  nuevasColumnas[colIdx] = nombre;
  return await cambiar(tabla.id, { columnas: nuevasColumnas });
};

export const eliminarColumna = async (tabla, colIdx) => {
  if (tabla.columnas.length <= 1) return;
  return await cambiar(tabla.id, {
    columnas: tabla.columnas.filter((_, i) => i !== colIdx),
    filas: tabla.filas.map(fila => ({ valores: fila.valores.filter((_, i) => i !== colIdx) })),
  });
};

/** `valores`: lo que va en cada columna, en orden (sin nada, la fila queda en blanco). */
export const agregarFila = async (tabla, valores = []) => {
  return await cambiar(tabla.id, {
    filas: [...tabla.filas, { valores: tabla.columnas.map((_, i) => valores[i] ?? '') }],
  });
};

export const eliminarFila = async (tabla, filaIdx) => {
  if (tabla.filas.length <= 1) return;
  return await cambiar(tabla.id, {
    filas: tabla.filas.filter((_, i) => i !== filaIdx),
  });
};

export const actualizarCelda = async (tabla, filaIdx, colIdx, valor) => {
  const nuevasFilas = tabla.filas.map(f => ({ valores: [...f.valores] }));
  nuevasFilas[filaIdx].valores[colIdx] = valor;
  return await cambiar(tabla.id, { filas: nuevasFilas });
};

// Mueve el elemento en `desde` a la posición `hasta` (mismo criterio que arrayMove de @dnd-kit).
const moverEnArray = (arr, desde, hasta) => {
  const copia = [...arr];
  const [item] = copia.splice(desde, 1);
  copia.splice(hasta, 0, item);
  return copia;
};

export const reordenarColumnas = async (tabla, desde, hasta) => {
  if (desde === hasta) return;
  return await cambiar(tabla.id, {
    columnas: moverEnArray(tabla.columnas, desde, hasta),
    filas: tabla.filas.map(fila => ({ valores: moverEnArray(fila.valores, desde, hasta) })),
  });
};

export const reordenarFilas = async (tabla, desde, hasta) => {
  if (desde === hasta) return;
  return await cambiar(tabla.id, {
    filas: moverEnArray(tabla.filas, desde, hasta),
  });
};

export const eliminarTabla = (id) => deleteDoc(doc(db, COLECCION, id));
