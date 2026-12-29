// Libro de cheques sin traer la historia entera.
// - Modo "pagina" (el normal): de a 20 cheques, los más nuevos primero; el total y la cantidad los calcula la base.
// - Modo "todo": solo cuando hace falta mirar todo el libro (buscar texto, filtrar por banco/endosado, ordenar por
//   otra columna o importar una planilla). Se bajan UNA vez y se filtran acá; no queda escuchando cambios.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection, query, orderBy, limit, startAfter, getDocs, getAggregateFromServer, sum, count,
} from 'firebase/firestore';
import { db } from '../firebase/config';

const COLECCION = 'libroCheques';
export const TAMANO_PAGINA = 20;

export const useChequesPaginados = ({ todo }) => {
  const [filas, setFilas] = useState([]);
  const [pagina, setPagina] = useState(0);
  const [haySiguiente, setHaySiguiente] = useState(false);
  const [resumen, setResumen] = useState({ cantidad: null, importe: null });
  const [maxNumero, setMaxNumero] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [version, setVersion] = useState(0);
  const cursores = useRef([null]);
  const col = collection(db, COLECCION);

  // Al cambiar de modo o recargar se vuelve a la primera página.
  useEffect(() => { cursores.current = [null]; setPagina(0); }, [todo, version]);

  // Cheques: una página, o todos.
  useEffect(() => {
    let vigente = true;
    setCargando(true);
    const q = todo
      ? query(col, orderBy('numero', 'asc'))
      : query(col, orderBy('numero', 'desc'), ...(cursores.current[pagina] ? [startAfter(cursores.current[pagina])] : []), limit(TAMANO_PAGINA + 1));
    getDocs(q).then((snap) => {
      if (!vigente) return;
      let docs = snap.docs;
      if (!todo) {
        setHaySiguiente(docs.length > TAMANO_PAGINA);
        docs = docs.slice(0, TAMANO_PAGINA);
        if (docs.length) cursores.current[pagina + 1] = docs[docs.length - 1];
      }
      setFilas(docs.map((d) => ({ id: d.id, ...d.data() })));
      setCargando(false);
    }).catch((e) => { console.error('Error al cargar cheques:', e); if (vigente) { setFilas([]); setCargando(false); } });
    return () => { vigente = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todo, pagina, version]);

  // Cantidad e importe de TODO el libro, contados por la base (no se bajan los cheques).
  useEffect(() => {
    let vigente = true;
    getAggregateFromServer(col, { cantidad: count(), importe: sum('importe') })
      .then((s) => { if (vigente) setResumen({ cantidad: s.data().cantidad, importe: s.data().importe }); })
      .catch(() => { if (vigente) setResumen({ cantidad: null, importe: null }); });
    getDocs(query(col, orderBy('numero', 'desc'), limit(1)))
      .then((s) => { if (vigente) setMaxNumero(s.docs[0]?.data().numero || 0); }).catch(() => {});
    return () => { vigente = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  return {
    filas, cargando, pagina, haySiguiente, resumen, maxNumero,
    siguiente: useCallback(() => { if (haySiguiente) setPagina((p) => p + 1); }, [haySiguiente]),
    anterior: useCallback(() => setPagina((p) => Math.max(0, p - 1)), []),
    recargar: useCallback(() => setVersion((v) => v + 1), []),
  };
};
