// Lo que escucha el monitor del negocio: la orden del gerente y, si pidió la planta, los pedidos y repartos de ese día solamente.
// No guarda nada. El monitor queda prendido solo, así que si se corta vuelve a intentar sin que nadie lo toque.
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { getLocalDateString } from '../utils/date';
import { COLECCION_PANTALLAS, ID_MONITOR, ordenVigente } from '../utils/ordenPantalla';
import { armarVista, cambiados } from '../utils/pantallaPlanta';

const REINTENTO_MS = 20000;
const MARCA_MS = 12000; // cuánto queda marcado lo que acaba de cambiar

/** Escucha y, si la base corta (sin permiso, fuera de horario, sin internet), prueba de nuevo cada tanto. */
const escuchar = (referencia, alLeer, alCortar) => {
  let cerrar = () => {};
  let reloj = null;
  let viva = true;
  const empezar = () => {
    cerrar = onSnapshot(referencia, { includeMetadataChanges: true }, (s) => { if (viva) { alLeer(s); alCortar(!!s.metadata?.fromCache); } }, (e) => {
      console.error('Pantalla de la planta:', e);
      if (!viva) return;
      alCortar(true);
      reloj = setTimeout(empezar, REINTENTO_MS);
    });
  };
  empezar();
  return () => { viva = false; clearTimeout(reloj); cerrar(); };
};

/** Un corte de pocos segundos no se avisa: al abrir siempre hay uno. */
const useDemorado = (valor, ms) => {
  const [demorado, setDemorado] = useState(false);
  useEffect(() => {
    if (!valor) { setDemorado(false); return undefined; }
    const id = setTimeout(() => setDemorado(true), ms);
    return () => clearTimeout(id);
  }, [valor, ms]);
  return demorado;
};

const filas = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));

/** La orden que manda ahora en el monitor (publicidad si no hay). `cortada`: hace rato que no se puede leer. */
export const useOrdenPantalla = () => {
  const [hoy, setHoy] = useState(getLocalDateString);
  const [guardada, setGuardada] = useState(null);
  const [corte, setCorte] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setHoy(getLocalDateString()), 30000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => escuchar(doc(db, COLECCION_PANTALLAS, ID_MONITOR), (s) => setGuardada(s.exists() ? s.data() : null), setCorte), []);
  const orden = useMemo(() => ordenVigente(guardada, hoy), [guardada, hoy]);
  return { orden, hoy, cortada: useDemorado(corte, 6000) };
};

/** Los pedidos y repartos del día de la orden, en vivo. */
export const usePantallaPlanta = (orden, cortada) => {
  const { fecha } = orden;
  const [datos, setDatos] = useState({ fecha: '', pedidos: null, repartos: [] });
  const [cortes, setCortes] = useState({});
  const [marcados, setMarcados] = useState([]);
  const previos = useRef(null);

  useEffect(() => {
    previos.current = null;
    setMarcados([]);
    setDatos({ fecha, pedidos: null, repartos: [] });
    const cortar = (cual) => (si) => setCortes((c) => (!!c[cual] === si ? c : { ...c, [cual]: si }));
    const delDia = (c) => query(collection(db, c), where('fecha', '==', fecha));
    const cerrar = [
      escuchar(delDia('pedidos'), (s) => {
        const pedidos = filas(s);
        const nuevos = previos.current ? cambiados(previos.current, pedidos) : [];
        previos.current = pedidos;
        if (nuevos.length) setMarcados(nuevos);
        setDatos((d) => ({ ...d, pedidos }));
      }, cortar('pedidos')),
      escuchar(delDia('pedidos_repartos'), (s) => { const repartos = filas(s); setDatos((d) => ({ ...d, repartos })); }, cortar('repartos')),
    ];
    return () => cerrar.forEach((f) => f());
  }, [fecha]);

  useEffect(() => {
    if (!marcados.length) return undefined;
    const id = setTimeout(() => setMarcados([]), MARCA_MS);
    return () => clearTimeout(id);
  }, [marcados]);

  const vista = useMemo(() => armarVista(orden, datos.pedidos || [], datos.repartos), [orden, datos]);
  const cortado = useDemorado(Object.values(cortes).some(Boolean), 6000);
  return { vista, marcados, cargando: datos.pedidos === null || datos.fecha !== fecha, sinConexion: cortado || cortada };
};
