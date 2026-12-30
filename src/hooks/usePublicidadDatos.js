// Lo que cambia cada día en el modo publicidad. Clima y noticias: un solo documento, que prepara el servidor
// (functions/src/publicidad.js). Dólar: de DolarApi, cada media hora. Si algo falla, esa parte no aparece.
import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

const HOY = ['pantalla_publicidad', 'hoy'];
const OCULTAS = ['pantalla_publicidad', 'ocultas'];
const MEDIA_HORA = 30 * 60e3;

const useDocumento = (ruta, activo = true) => {
  const [dato, setDato] = useState(null);
  const clave = ruta.join('/');
  useEffect(() => {
    if (!activo) return undefined;
    return onSnapshot(doc(db, ...clave.split('/')), (s) => setDato(s.data() || null), () => setDato(null));
  }, [clave, activo]);
  return dato;
};

/** Clima, noticias y cuáles se sacaron. `activo` = false no lee nada. */
export const useClimaYNoticias = (activo = true) => {
  const hoy = useDocumento(HOY, activo);
  const ocultas = useDocumento(OCULTAS, activo);
  return { clima: hoy?.clima || null, noticias: hoy?.noticias || null, ocultas: ocultas?.ids || [] };
};

/** Saca (o vuelve a poner) una noticia. Se guardan solo las últimas 40. */
export const guardarOcultas = (ids) => setDoc(doc(db, ...OCULTAS), { ids: ids.slice(-40) });

export const useDolarPantalla = (activo = true) => {
  const [dolar, setDolar] = useState(null);
  useEffect(() => {
    if (!activo) return undefined;
    let vigente = true;
    const traer = async () => {
      try {
        const r = await fetch('https://dolarapi.com/v1/dolares', { signal: AbortSignal.timeout(15000) });
        const lista = r.ok ? await r.json() : null;
        if (vigente && Array.isArray(lista)) setDolar(lista);
      } catch { /* queda el último: si se pone viejo, la escena no aparece */ }
    };
    traer();
    const id = setInterval(traer, MEDIA_HORA);
    return () => { vigente = false; clearInterval(id); };
  }, [activo]);
  return dolar;
};
