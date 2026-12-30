// Catálogo de cortes / productos (`cortes`). Un corte se archiva, no se borra. `cortes` es siempre la lista completa.
import { addDoc, arrayUnion, collection, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { normalizarNombre } from '../utils/nombres';

const COLECCION = 'cortes';
const limpiar = (t) => String(t || '').trim().replace(/\s+/g, ' ');

export const buscarCorteExacto = (cortes, nombre) => {
  const clave = normalizarNombre(nombre);
  return (clave && cortes.find((c) => c.nombreNormalizado === clave)) || null;
};

export const archivarCorte = async (id) => {
  await updateDoc(doc(db, COLECCION, id), { activo: false, updatedAt: serverTimestamp() });
};
export const reactivarCorte = async (id) => {
  await updateDoc(doc(db, COLECCION, id), { activo: true, updatedAt: serverTimestamp() });
};

/** Crea el corte o, si ya existe (aunque esté archivado), lo reactiva. Devuelve { id, nombre, creado }. */
export const crearCorte = async (cortes, nombre, categoria = '') => {
  const limpio = limpiar(nombre);
  if (!limpio) throw new Error('El nombre es obligatorio');
  const existente = buscarCorteExacto(cortes, limpio);
  if (existente) {
    if (existente.activo === false) await reactivarCorte(existente.id);
    return { id: existente.id, nombre: existente.nombre, creado: false };
  }
  const ref = await addDoc(collection(db, COLECCION), {
    nombre: limpio,
    nombreNormalizado: normalizarNombre(limpio),
    categoria: String(categoria || '').trim(),
    activo: true,
    base: false,
    orden: 1000 + cortes.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { id: ref.id, nombre: limpio, creado: true };
};

/** Cambia el nombre en el catálogo (las entradas ya cargadas conservan el que tenían). */
export const renombrarCorte = async (cortes, id, nombre) => {
  const limpio = limpiar(nombre);
  if (!limpio) return { ok: false, motivo: 'El nombre es obligatorio' };
  const otro = buscarCorteExacto(cortes, limpio);
  if (otro && otro.id !== id) return { ok: false, motivo: `Ya existe un corte llamado "${otro.nombre}"` };
  await updateDoc(doc(db, COLECCION, id), {
    nombre: limpio, nombreNormalizado: normalizarNombre(limpio), updatedAt: serverTimestamp(),
  });
  return { ok: true };
};

/** Categoría mayor del corte (Cerdo, Embutidos…). Texto libre; vacío = sin categoría. */
export const cambiarCategoria = async (id, categoria) => {
  await updateDoc(doc(db, COLECCION, id), { categoria: limpiar(categoria), updatedAt: serverTimestamp() });
};

/**
 * Guarda un texto como alias de un corte ("asado tira" → Asado tira) para que la
 * próxima vez entre solo. Rechaza si el texto ya es nombre o alias de OTRO corte.
 */
export const agregarAlias = async (cortes, id, texto) => {
  const limpio = limpiar(texto);
  const clave = normalizarNombre(limpio);
  if (!clave) return { ok: false, motivo: 'El texto está vacío' };
  const dueno = cortes.find((c) => c.nombreNormalizado === clave
    || (c.alias || []).some((a) => normalizarNombre(a) === clave));
  if (dueno && dueno.id !== id) return { ok: false, motivo: `"${limpio}" ya es de "${dueno.nombre}"` };
  if (dueno && dueno.id === id) return { ok: true, yaExistia: true };
  await updateDoc(doc(db, COLECCION, id), { alias: arrayUnion(limpio), updatedAt: serverTimestamp() });
  return { ok: true };
};

// ── Facturación: el mismo catálogo con un código ───────────────────────────

export const siguienteCodigo = (cortes) => cortes.reduce((m, c) => Math.max(m, Number(c.codigoFacturacion) || 0), 0) + 1;

export const ponerCodigo = (id, codigo) => updateDoc(doc(db, COLECCION, id), { codigoFacturacion: codigo, updatedAt: serverTimestamp() });

/** Alta de un producto para facturar: el corte (nuevo o existente) y, si no tenía, su código. */
export const agregarProducto = async (cortes, { descripcion, categoria = '' }) => {
  const { id } = await crearCorte(cortes, descripcion, categoria);
  const actual = cortes.find((c) => c.id === id);
  if (!actual || actual.codigoFacturacion == null) await ponerCodigo(id, siguienteCodigo(cortes));
  return id;
};

/**
 * Ordenar el catálogo: cada acción { id, accion: 'unir'|'numerar', destinoId, codigo }.
 * Unir = el producto queda archivado (no se borra) y su nombre pasa a ser alias del que se conserva.
 */
export const aplicarOrden = async (cortes, acciones) => {
  const lote = writeBatch(db);
  acciones.forEach((a) => {
    const origen = cortes.find((c) => c.id === a.id);
    if (!origen) return;
    if (a.accion === 'unir') {
      const nombres = [origen.nombre, ...(origen.alias || [])];
      lote.update(doc(db, COLECCION, a.destinoId), { alias: arrayUnion(...nombres), ...(a.codigoDestino != null ? { codigoFacturacion: a.codigoDestino } : {}), updatedAt: serverTimestamp() });
      lote.update(doc(db, COLECCION, a.id), { activo: false, fusionadoCon: a.destinoId, updatedAt: serverTimestamp() });
    } else {
      lote.update(doc(db, COLECCION, a.id), { codigoFacturacion: a.codigo, updatedAt: serverTimestamp() });
    }
  });
  await lote.commit();
};
