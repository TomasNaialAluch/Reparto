// De dónde salen los datos de los widgets.
// Clima: el navegador se lo pide directo al Instituto Meteorológico de Noruega (gratis, sin clave) y lo guarda una hora.
// Noticias: las deja el servidor en la base una vez por hora (functions/src/noticiasInicio.js).
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../../firebase/config';
import { URL_CLIMA, resumirClima, temperaturaAhora } from '../../../utils/clima';

export const HORA = 3600e3;
const CLAVE = 'widget-clima';
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; } };

export const traerClima = async () => {
  const guardado = leer();
  if (guardado?.dias?.length && Date.now() - guardado.generado < HORA) return guardado;
  const r = await fetch(URL_CLIMA, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const json = await r.json();
  const ahora = Date.now();
  const clima = resumirClima(json, ahora);
  if (!clima) throw new Error('sin datos');
  const dato = { ...clima, actual: temperaturaAhora(json, ahora) };
  try { localStorage.setItem(CLAVE, JSON.stringify(dato)); } catch { /* sin almacenamiento */ }
  return dato;
};

const sirve = (d) => d?.temas && Date.now() - d.generado < 24 * HORA;
export const traerNoticias = async () => {
  const d = await getDoc(doc(db, 'pantalla_publicidad', 'inicio')).then((s) => s.data(), () => null);
  if (sirve(d)) return d;
  // En la copia local, mientras la función no esté publicada, las busca la propia compu (ver vite.config.js).
  if (import.meta.env.DEV) {
    const r = await fetch('/noticias-local');
    if (r.ok) return r.json();
  }
  throw new Error('sin noticias');
};
