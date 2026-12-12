// Escucha lo que entra por los bots en toda la app (no solo en Pedidos): suena, avisa y repite
// cada 2 minutos mientras haya algo que nadie vio. Funciona con Mi Reparto abierto.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Timestamp, collection, doc, onSnapshot, query, serverTimestamp, updateDoc, where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { pendientesDe, porAnunciar } from '../utils/avisos';
import { ORIGENES_CHAT, TIPOS_WEB } from '../utils/pedidosWeb';
import { destrabar, sonar } from '../utils/sonidoAvisos';
import { AvisosContext } from './avisosContext';

const REPETIR_MS = 120000;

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
  // Dos consultas: lo que entró por chat o WhatsApp, y los pedidos anotados a mano a los que
  // el bot les sumó algo (esos conservan origen "manual").
  const [porOrigen, setPorOrigen] = useState({ listo: false, docs: [] });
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
    const porChat = onSnapshot(
      query(pedidos, where('origen', 'in', ORIGENES_CHAT)),
      (s) => { setPorOrigen({ listo: true, docs: leer(s) }); setError(null); },
      fallo
    );
    const conNovedad = onSnapshot(
      query(pedidos, where('novedadBot', '>', Timestamp.fromMillis(0))),
      (s) => setSumados(leer(s)),
      fallo
    );
    return () => { porChat(); conNovedad(); };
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

  const docs = useMemo(
    () => [...new Map([...porOrigen.docs, ...sumados].map((d) => [d.id, d])).values()],
    [porOrigen.docs, sumados]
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
    () => ({ avisos, docs, loading: !porOrigen.listo && !error, error, marcarVisto, alertas, cerrarAlertas }),
    [avisos, docs, porOrigen.listo, error, marcarVisto, alertas, cerrarAlertas]
  );

  return <AvisosContext.Provider value={valor}>{children}</AvisosContext.Provider>;
};
