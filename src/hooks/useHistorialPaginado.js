// Historial de una colección, de lo más nuevo a lo más viejo, que se baja de a poco (nunca todo junto).
// Sirve para listas que pueden tener miles de filas: lo resuelto, lo ya revisado, etc.
// Firestore filtra por fecha (`creada`); lo demás lo decide `acepta`. Como no necesita índices compuestos,
// funciona sin tocar la base: si en un lote entran pocas filas que sirvan, sigue pidiendo lotes hasta juntar `objetivo`.
import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, startAfter, where } from 'firebase/firestore';
import { db } from '../firebase/config';

export const useHistorialPaginado = ({
  coleccion, activo, dias, acepta, lote = 100, objetivo = 30, maxLotes = 8,
}) => {
  const [items, setItems] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [hayMas, setHayMas] = useState(true);
  const [error, setError] = useState(null);
  const cursor = useRef(null);
  const corrida = useRef(0);
  const aceptaRef = useRef(acepta);
  aceptaRef.current = acepta;

  const cargarMas = useCallback(async () => {
    const mia = corrida.current;
    setCargando(true);
    try {
      const nuevos = [];
      let fin = false;
      for (let i = 0; i < maxLotes && nuevos.length < objetivo && !fin; i += 1) {
        const pasos = [];
        if (dias) pasos.push(where('creada', '>=', new Date(Date.now() - dias * 86400000).toISOString()));
        pasos.push(orderBy('creada', 'desc'));
        if (cursor.current) pasos.push(startAfter(cursor.current));
        pasos.push(limit(lote));
        const snap = await getDocs(query(collection(db, coleccion), ...pasos));
        if (mia !== corrida.current) return;
        if (snap.docs.length) cursor.current = snap.docs[snap.docs.length - 1];
        fin = snap.docs.length < lote;
        nuevos.push(...snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter(aceptaRef.current));
      }
      setItems((prev) => {
        const vistos = new Set(prev.map((x) => x.id));
        return [...prev, ...nuevos.filter((x) => !vistos.has(x.id))];
      });
      setHayMas(!fin);
      setError(null);
    } catch (err) {
      if (mia !== corrida.current) return;
      console.error('Error al cargar el historial:', err);
      setError(err.message);
    } finally {
      if (mia === corrida.current) setCargando(false);
    }
  }, [coleccion, dias, lote, objetivo, maxLotes]);

  // Al abrir, o al cambiar el período, se arranca de nuevo desde lo más reciente.
  useEffect(() => {
    corrida.current += 1;
    cursor.current = null;
    setItems([]);
    setHayMas(true);
    setError(null);
    setCargando(false);
    if (activo) cargarMas();
  }, [activo, cargarMas]);

  /** Saca una fila de la lista (por ejemplo, la que se reabrió o se borró). */
  const quitar = useCallback((id) => setItems((prev) => prev.filter((x) => x.id !== id)), []);

  return { items, cargando, hayMas, error, cargarMas, quitar };
};
