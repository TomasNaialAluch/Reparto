// Escucha lo que entra por los bots en toda la app (no solo en Pedidos): suena, avisa y repite
// cada 2 minutos mientras haya algo que nadie vio. Funciona con Mi Reparto abierto.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { aAviso, pendientesDe, porAnunciar } from '../utils/avisos';
import { ORIGENES_CHAT, TIPOS_WEB } from '../utils/pedidosWeb';
import { destrabar, sonar } from '../utils/sonidoAvisos';
import { AvisosContext } from './avisosContext';

const REPETIR_MS = 120000;
const ULTIMOS = 20;

// Solo lo del chat o WhatsApp, o lo anotado a mano a lo que el bot le sumó algo.
const delBot = (d) => ORIGENES_CHAT.includes(d.origen) || d.novedadBot;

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
  // Consultas acotadas, para que la app no cargue los pedidos de toda la historia:
  // - lo que sigue abierto (pendiente o armado), de cualquier día: nunca se pierde un aviso;
  // - los últimos que entraron y los últimos a los que el bot les escribió, solo para saber
  //   cuándo fue la última actividad del bot.
  // Los resueltos NO se bajan acá: Pedidos los pide de a poco, con paginación, cuando se abren.
  const [abiertos, setAbiertos] = useState({ listo: false, docs: [] });
  const [ultimos, setUltimos] = useState([]);
  const [conNovedad, setConNovedad] = useState([]);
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
    const sinCerrar = onSnapshot(
      query(pedidos, where('estado', 'in', ['pendiente', 'armado'])),
      (s) => { setAbiertos({ listo: true, docs: leer(s) }); setError(null); },
      fallo
    );
    const ultimosEntrados = onSnapshot(query(pedidos, orderBy('creada', 'desc'), limit(ULTIMOS)), (s) => setUltimos(leer(s)), fallo);
    const ultimasNovedades = onSnapshot(
      query(pedidos, orderBy('novedadBot', 'desc'), limit(ULTIMOS)),
      (s) => setConNovedad(leer(s)),
      fallo
    );
    return () => { sinCerrar(); ultimosEntrados(); ultimasNovedades(); };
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
  const docs = useMemo(() => abiertos.docs.filter(delBot), [abiertos.docs]);
  // Cuándo escribió el bot por última vez, sea lo que sea que haya quedado abierto o resuelto.
  const ultimoDelBot = useMemo(
    () => Math.max(0, ...[...abiertos.docs, ...ultimos, ...conNovedad].filter(delBot).map((d) => aAviso(d).momento)),
    [abiertos.docs, ultimos, conNovedad]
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
    () => ({ avisos, docs, ultimoDelBot, loading: !abiertos.listo && !error, error, marcarVisto, alertas, cerrarAlertas }),
    [avisos, docs, ultimoDelBot, abiertos.listo, error, marcarVisto, alertas, cerrarAlertas]
  );

  return <AvisosContext.Provider value={valor}>{children}</AvisosContext.Provider>;
};
