// Escucha lo que entra por los bots en toda la app (no solo en Pedidos): suena, avisa y repite
// cada 2 minutos mientras haya algo que nadie vio. Funciona con Mi Reparto abierto.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { DIAS_RECIENTES, pendientesDe, porAnunciar } from '../utils/avisos';
import { ORIGENES_CHAT, TIPOS_WEB } from '../utils/pedidosWeb';
import { destrabar, sonar } from '../utils/sonidoAvisos';
import { AvisosContext } from './avisosContext';

const REPETIR_MS = 120000;
const MAX_SUMADOS = 100;

const notificarSistema = (frescos) => {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    frescos.slice(0, 3).forEach((a) => {
      const n = new Notification(`${TIPOS_WEB[a.tipo].texto} · ${a.nombre}`, {
        body: a.renglones.map((r) => r.texto).join('\n').slice(0, 160),
        tag: `aviso-${a.id}`,
      });
      n.onclick = () => window.focus();
    });
  } catch { /* Chrome en Android no deja sin service worker: queda el aviso dentro de la app */ }
};

export const AvisosProvider = ({ children }) => {
  // Tres consultas acotadas, para que la página no cargue todos los pedidos de la historia:
  // - lo que sigue abierto (pendiente o armado), de cualquier día: nunca se pierde un aviso;
  // - lo que entró en los últimos DIAS_RECIENTES días (de ahí salen los resueltos recientes);
  // - los pedidos anotados a mano a los que el bot les sumó algo (conservan origen "manual"), los últimos.
  const [abiertos, setAbiertos] = useState({ listo: false, docs: [] });
  const [recientes, setRecientes] = useState([]);
  const [sumados, setSumados] = useState([]);
  const [error, setError] = useState(null);
  const [alertas, setAlertas] = useState([]);
  const anunciados = useRef(new Map());

  useEffect(() => {
    const leer = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
    const fallo = (err) => {
      console.error('Error al escuchar los avisos:', err);
      setError(err.message);
    };
    const pedidos = collection(db, 'pedidos');
    const desde = new Date(Date.now() - DIAS_RECIENTES * 86400000).toISOString();
    const sinCerrar = onSnapshot(
      query(pedidos, where('estado', 'in', ['pendiente', 'armado'])),
      (s) => { setAbiertos({ listo: true, docs: leer(s) }); setError(null); },
      fallo
    );
    const ultimos = onSnapshot(query(pedidos, where('creada', '>=', desde)), (s) => setRecientes(leer(s)), fallo);
    const conNovedad = onSnapshot(
      query(pedidos, orderBy('novedadBot', 'desc'), limit(MAX_SUMADOS)),
      (s) => setSumados(leer(s)),
      fallo
    );
    return () => { sinCerrar(); ultimos(); conNovedad(); };
  }, []);

  useEffect(() => {
    // Los botones de sonido se manejan solos: si se destrabara al apoyar el dedo, el botón cambiaría
    // antes de soltar y el mismo toque lo apagaría.
    const toque = (e) => { if (!e.target?.closest?.('.avisos-controles')) destrabar(); };
    window.addEventListener('pointerdown', toque);
    window.addEventListener('keydown', toque);
    return () => {
      window.removeEventListener('pointerdown', toque);
      window.removeEventListener('keydown', toque);
    };
  }, []);

  // Solo lo del chat o WhatsApp, o lo anotado a mano a lo que el bot le sumó algo.
  const docs = useMemo(
    () => [...new Map([...abiertos.docs, ...recientes, ...sumados].map((d) => [d.id, d])).values()]
      .filter((d) => ORIGENES_CHAT.includes(d.origen) || d.novedadBot),
    [abiertos.docs, recientes, sumados]
  );
  const avisos = useMemo(() => pendientesDe(docs), [docs]);
  const nuevas = avisos.filter((a) => a.estado === 'nueva').length;

  useEffect(() => {
    const { frescos, anunciados: siguiente } = porAnunciar(avisos, anunciados.current);
    anunciados.current = siguiente;
    if (frescos.length === 0) return;
    setAlertas((prev) => [...new Set([...frescos.map((a) => a.id), ...prev])]);
    sonar();
    notificarSistema(frescos);
  }, [avisos]);

  useEffect(() => {
    if (!nuevas) return undefined;
    const intervalo = setInterval(sonar, REPETIR_MS);
    return () => clearInterval(intervalo);
  }, [nuevas > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // La cantidad sin ver también va en el título de la pestaña del navegador.
  useEffect(() => {
    const original = document.title.replace(/^\(\d+\) /, '');
    document.title = nuevas ? `(${nuevas}) ${original}` : original;
  }, [nuevas]);

  const marcarVisto = useCallback((ids) => Promise.all(
    ids.map((id) => updateDoc(doc(db, 'pedidos', id), { vistoEn: serverTimestamp() }))
  ).catch((err) => console.error('No se pudo marcar como visto:', err)), []);

  const cerrarAlertas = useCallback(() => setAlertas([]), []);

  const valor = useMemo(
    () => ({ avisos, docs, loading: !abiertos.listo && !error, error, marcarVisto, alertas, cerrarAlertas }),
    [avisos, docs, abiertos.listo, error, marcarVisto, alertas, cerrarAlertas]
  );

  return <AvisosContext.Provider value={valor}>{children}</AvisosContext.Provider>;
};
