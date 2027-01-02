// Copia de los datos en un archivo de texto (JSON) y vuelta. Las fechas de la base se marcan para no perderlas.
// La usan la pantalla Saldos iniciales y scripts/copia.mjs.
export const aTexto = (v) => {
  if (v === null || v === undefined || typeof v !== 'object') return v ?? null;
  if (typeof v.toDate === 'function' && v.seconds !== undefined) return { __fecha: [v.seconds, v.nanoseconds] };
  if (v instanceof Date) return { __fecha: [Math.floor(v.getTime() / 1000), (v.getTime() % 1000) * 1e6] };
  if (typeof v.latitude === 'number' && typeof v.longitude === 'number') return { __lugar: [v.latitude, v.longitude] };
  if (Array.isArray(v)) return v.map(aTexto);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, aTexto(x)]));
};

/** `crear`: { fecha(segundos, nanos), lugar(lat, lng) } de la librería que esté guardando. */
export const deTexto = (v, crear) => {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => deTexto(x, crear));
  if (v.__fecha) return crear.fecha(...v.__fecha);
  if (v.__lugar) return crear.lugar(...v.__lugar);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deTexto(x, crear)]));
};

/** Igual aunque los campos vengan en otro orden. */
export const iguales = (a, b) => {
  const orden = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, orden(v[k])])) : Array.isArray(v) ? v.map(orden) : v);
  return JSON.stringify(orden(a)) === JSON.stringify(orden(b));
};
