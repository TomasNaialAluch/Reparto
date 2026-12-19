// Facturas de a páginas (50 por vez), con filtro y orden hechos por la base. Nunca trae la colección entera,
// así que sigue andando igual de rápido con decenas de miles de facturas.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection, query, where, orderBy, limit, startAfter, getDocs, getCountFromServer, doc, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { especificacion, TAMANO_PAGINA } from '../utils/consultaFacturas';

const COLECCION = 'facturacion_facturas';

export const useFacturasPaginadas = (filtro) => {
  const clave = JSON.stringify(filtro || {});
  const [facturas, setFacturas] = useState([]);
  const [pagina, setPagina] = useState(0);
  const [haySiguiente, setHaySiguiente] = useState(false);
  const [total, setTotal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState('');
  const [version, setVersion] = useState(0);
  const cursores = useRef([null]); // cursores[i] = desde dónde empieza la página i

  const construir = useCallback(() => especificacion(JSON.parse(clave)), [clave]);

  // Cambió el filtro (o se pidió recargar): se vuelve a la primera página.
  useEffect(() => { cursores.current = [null]; setPagina(0); }, [clave, version]);

  useEffect(() => {
    let vigente = true;
    const spec = construir();
    if (spec.falta) { setFacturas([]); setHaySiguiente(false); setTotal(null); setAviso(spec.falta); setLoading(false); return undefined; }
    setAviso(''); setLoading(true);
    const base = [collection(db, COLECCION), ...spec.donde.map(([c, o, v]) => where(c, o, v)), orderBy(spec.orden[0], spec.orden[1])];
    const cursor = cursores.current[pagina];
    const q = query(...base, ...(cursor ? [startAfter(cursor)] : []), limit(TAMANO_PAGINA + 1));
    getDocs(q).then((snap) => {
      if (!vigente) return;
      const docs = snap.docs;
      setHaySiguiente(docs.length > TAMANO_PAGINA);
      const visibles = docs.slice(0, TAMANO_PAGINA);
      if (visibles.length) cursores.current[pagina + 1] = visibles[visibles.length - 1];
      setFacturas(visibles.map((d) => ({ id: d.id, ...d.data() })));
      setError(null); setLoading(false);
    }).catch((e) => { if (!vigente) return; console.error('Error al cargar facturas:', e); setError(e.message); setFacturas([]); setLoading(false); });
    return () => { vigente = false; };
  }, [construir, pagina, version]);

  // Total de la búsqueda (lo cuenta la base, no se bajan las facturas).
  useEffect(() => {
    let vigente = true;
    const spec = construir();
    if (spec.falta) return undefined;
    getCountFromServer(query(collection(db, COLECCION), ...spec.donde.map(([c, o, v]) => where(c, o, v))))
      .then((s) => { if (vigente) setTotal(s.data().count); }).catch(() => { if (vigente) setTotal(null); });
    return () => { vigente = false; };
  }, [construir, version]);

  return {
    facturas, loading, error, aviso, pagina, haySiguiente, total,
    siguiente: () => { if (haySiguiente) setPagina((p) => p + 1); },
    anterior: () => setPagina((p) => Math.max(0, p - 1)),
    recargar: () => setVersion((v) => v + 1),
  };
};

/** Mantiene al día solo las facturas que tienen una ventana abierta (por id), no la colección entera. */
export const useFacturasAbiertas = (ids) => {
  const [mapa, setMapa] = useState({});
  const clave = [...new Set(ids.filter(Boolean))].sort().join('|');
  useEffect(() => {
    const lista = clave ? clave.split('|') : [];
    const bajas = lista.map((id) => onSnapshot(doc(db, COLECCION, id),
      (s) => setMapa((m) => ({ ...m, [id]: s.exists() ? { id, ...s.data() } : null })),
      (e) => console.error('Error al cargar factura:', e)));
    return () => bajas.forEach((b) => b());
  }, [clave]);
  return mapa;
};
