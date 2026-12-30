// Ubicación en vivo del chofer. Lógica pura.
//
// Cómo se guarda: UN solo documento por reparto, `chofer_ubicaciones/{repartoId}`, que se va pisando con la última
// posición (no se acumula un historial: es barato de leer y de escribir).
//   { repartoId, fecha, chofer: mail, nombre, lat, lng, precision (m), velocidad (m/s|null), rumbo (grados|null),
//     activo: true|false, ts: serverTimestamp }
// `activo: false` = el chofer dejó de compartir (la página muestra "sin señal" en vez de una posición vieja).
// Quien lo consulta (el gerente, y más adelante el seguimiento de clientes desde el servidor) lee solo ese documento.

export const MIN_SEGUNDOS = 20; // no se manda más seguido que esto…
export const MIN_METROS = 30; // …salvo que se haya movido al menos esto
export const MAX_SEGUNDOS = 90; // y aunque esté quieto, se avisa cada tanto para que se vea que sigue conectado
export const VENCE_MIN = 5; // pasados estos minutos sin novedades se considera "sin señal"

const R = 6371000;
const rad = (g) => (g * Math.PI) / 180;

/** Distancia en metros entre dos puntos { lat, lng }. */
export const distanciaM = (a, b) => {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** ¿Vale la pena mandar esta posición? `ultima` = { lat, lng, en: ms } de lo último que se mandó (o null). */
export const debeEnviar = (ultima, nueva, ahoraMs = Date.now()) => {
  if (!ultima) return true;
  const seg = (ahoraMs - ultima.en) / 1000;
  if (seg < MIN_SEGUNDOS) return false;
  if (seg >= MAX_SEGUNDOS) return true;
  return distanciaM(ultima, nueva) >= MIN_METROS;
};

/** Lo que se guarda, con los números redondeados (nada de 15 decimales). */
export const armarPosicion = ({ coords }, { repartoId, fecha, chofer, nombre }) => ({
  repartoId,
  fecha,
  chofer,
  nombre: nombre || '',
  lat: Math.round(coords.latitude * 1e6) / 1e6,
  lng: Math.round(coords.longitude * 1e6) / 1e6,
  precision: Math.round(coords.accuracy || 0),
  velocidad: Number.isFinite(coords.speed) ? Math.round(coords.speed * 10) / 10 : null,
  rumbo: Number.isFinite(coords.heading) ? Math.round(coords.heading) : null,
  activo: true,
});

/** { texto, vivo }: "hace 2 min" / "sin señal". `ts` puede ser un Timestamp de Firestore, una Date o milisegundos. */
export const estadoUbicacion = (ubi, ahoraMs = Date.now()) => {
  if (!ubi) return { vivo: false, texto: 'Todavía no compartió su ubicación' };
  const ms = ubi.ts?.toMillis ? ubi.ts.toMillis() : ubi.ts instanceof Date ? ubi.ts.getTime() : Number(ubi.ts) || 0;
  const min = Math.max(0, Math.round((ahoraMs - ms) / 60000));
  if (ubi.activo === false) return { vivo: false, texto: 'Dejó de compartir la ubicación' };
  if (!ms) return { vivo: true, texto: 'Ahora' };
  if (min >= VENCE_MIN) return { vivo: false, texto: `Sin señal desde hace ${min} min` };
  return { vivo: true, texto: min < 1 ? 'Ahora' : `Hace ${min} min` };
};

export const enlaceMapa = (ubi) => (ubi ? `https://www.google.com/maps?q=${ubi.lat},${ubi.lng}` : '');
