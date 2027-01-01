// Lo que leen la app del chofer y el seguimiento del gerente: ubicación en vivo y paradas.
// Lo que se guarda (posición, entregas y cobros) está en src/acciones/entregas.js.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { cortarPosicion, guardarPosicion } from '../acciones/entregas';
import { armarPosicion, debeEnviar } from '../utils/ubicacionChofer';

/** La última posición del chofer de un reparto (se actualiza sola). */
export const useUbicacionReparto = (repartoId) => {
  const [ubi, setUbi] = useState(null);
  useEffect(() => {
    setUbi(null);
    if (!repartoId) return undefined;
    return onSnapshot(doc(db, 'chofer_ubicaciones', repartoId),
      (s) => setUbi(s.exists() ? s.data() : null),
      (e) => console.error('Error al leer la ubicación del chofer:', e));
  }, [repartoId]);
  return ubi;
};

/**
 * Compartir la ubicación del chofer mientras la pantalla está abierta y a la vista (el navegador la corta en segundo plano).
 * Manda una posición cada tanto (ver debeEnviar), no cada movimiento. Queda atada al reparto con el que se empezó:
 * si se elige otro, se deja de compartir, para no mostrarle a nadie una camioneta que no es la suya.
 */
export const useCompartirUbicacion = ({ repartoId, fecha, chofer, nombre, alMover }) => {
  const [activa, setActiva] = useState(false);
  const [error, setError] = useState('');
  const mover = useRef(alMover); // recibe cada punto: { lat, lng, precision }
  mover.current = alMover;
  const sesion = useRef(null); // { id, vigilante, reloj, pantalla, ultima }

  const detener = useCallback(() => {
    const s = sesion.current;
    if (!s) return;
    sesion.current = null;
    navigator.geolocation.clearWatch(s.vigilante);
    clearInterval(s.reloj);
    document.removeEventListener('visibilitychange', s.alVolver);
    s.pantalla?.release?.().catch(() => {});
    setActiva(false);
    if (s.ultima) cortarPosicion(s.id).catch(() => {});
  }, []);

  const iniciar = useCallback(() => {
    if (!navigator.geolocation) { setError('Este aparato no puede compartir la ubicación.'); return; }
    if (!repartoId || sesion.current) return;
    setError('');
    setActiva(true);
    const s = { id: repartoId, ultima: null };
    sesion.current = s;
    const recibir = (pos) => {
      if (sesion.current !== s) return;
      setError('');
      const punto = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      mover.current?.({ ...punto, precision: pos.coords.accuracy });
      if (!debeEnviar(s.ultima, punto)) return;
      s.ultima = { ...punto, en: Date.now() };
      guardarPosicion(s.id, armarPosicion(pos, { repartoId: s.id, fecha, chofer, nombre }))
        .catch(() => setError('No se pudo mandar la ubicación.'));
    };
    const fallar = (e) => {
      if (sesion.current !== s) return;
      if (e.code === 1) { detener(); setError('No diste permiso para usar la ubicación. Activalo en el navegador.'); }
      else setError('No se pudo tomar la ubicación. Se sigue intentando.');
    };
    const opciones = { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 };
    s.vigilante = navigator.geolocation.watchPosition(recibir, fallar, opciones);
    // Parado, el navegador puede no avisar nada: se pregunta cada tanto para que no figure "sin señal".
    s.reloj = setInterval(() => navigator.geolocation.getCurrentPosition(recibir, () => {}, opciones), 60000);
    // Que no se apague la pantalla (si el aparato lo permite): apagada, deja de mandar.
    // El navegador suelta este pedido al salir de la pantalla, así que se repite al volver (por ejemplo, de Google Maps).
    s.alVolver = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then((p) => { if (sesion.current === s) s.pantalla = p; else p.release(); }).catch(() => {});
      navigator.geolocation.getCurrentPosition(recibir, () => {}, opciones);
    };
    document.addEventListener('visibilitychange', s.alVolver);
    s.alVolver();
  }, [repartoId, fecha, chofer, nombre, detener]);

  useEffect(() => detener, [repartoId, detener]); // al cambiar de reparto o cerrar la pantalla
  return { activa, error, iniciar, detener };
};

/** Paradas del día con su dirección y punto en el mapa: { [clienteId]: { detalle, lat, lng, orden } }, en el orden del recorrido. Lee los recorridos que arma el gerente. */
export const useParadasDelDia = (fecha) => {
  const dia = new Date(`${fecha}T12:00:00`).getDay();
  const [uniones, setUniones] = useState(null);
  const [docs, setDocs] = useState({});
  const guardaEn = Number(uniones?.[dia] ?? dia); // un día unido guarda sus paradas en el día con el que se unió
  const escuchar = (clave, ruta) => onSnapshot(doc(db, 'pedidos_recorridos', ruta),
    (s) => setDocs((d) => ({ ...d, [clave]: s.data() || {} })), () => setDocs((d) => ({ ...d, [clave]: {} })));
  useEffect(() => {
    const subs = [
      onSnapshot(doc(db, 'pedidos_recorridos', 'uniones'), (s) => setUniones(s.data()?.dias || {}), () => setUniones({})),
      escuchar('fecha', fecha),
      escuchar('especial', `especial-${fecha}`),
    ];
    return () => subs.forEach((u) => u());
   
  }, [fecha]);
  useEffect(() => escuchar('semana', `semana-${guardaEn}`), [guardaEn]);

  return useMemo(() => {
    const mapa = {};
    const todas = [docs.semana, docs.fecha, docs.especial].flatMap((d) => d?.paradas || []);
    const guardado = docs.fecha?.orden || [];
    const lugar = (p) => { const i = guardado.indexOf(p.id); return i < 0 ? guardado.length : i; };
    [...todas].sort((a, b) => lugar(a) - lugar(b)).forEach((p, orden) => { if (p?.id) mapa[p.id] = { ...p, orden }; });
    return mapa;
  }, [docs]);
};
