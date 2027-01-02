// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// El clima de la semana: lo usan la segunda pantalla (lo arma el servidor) y el widget del Inicio (lo pide el navegador).
const HORA = 3600e3;
export const diaArgentina = (ms) => new Date(ms - 3 * HORA).toISOString().slice(0, 10);

// Instituto Meteorológico de Noruega (api.met.no): datos de todo el mundo, sin clave, licencia CC BY 4.0 (se cita en pantalla).
// Coordenadas del local: las del enlace de mapa de la página de La Trinidad.
export const URL_CLIMA = 'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=-34.6579&lon=-58.5036';

/** Pronóstico por hora → un renglón por día: mínima, máxima y sol / nublado / lluvia (mirando de 7 a 21 hs). */
export const resumirClima = (json, ahora) => {
  const dias = new Map();
  for (const p of json?.properties?.timeseries || []) {
    const ms = Date.parse(p.time);
    const temp = p.data?.instant?.details?.air_temperature;
    if (!Number.isFinite(ms) || !Number.isFinite(temp)) continue;
    const fecha = diaArgentina(ms);
    if (!dias.has(fecha)) dias.set(fecha, { temps: [], sol: 0, horas: 0, mm: 0 });
    const d = dias.get(fecha);
    d.temps.push(temp);
    const hora = new Date(ms - 3 * HORA).getUTCHours();
    if (hora < 7 || hora > 20) continue;
    // Los primeros días vienen por hora; los últimos, cada 6.
    const tramo = p.data.next_1_hours || p.data.next_6_hours;
    if (!tramo) continue;
    d.horas += 1;
    d.mm += tramo.details?.precipitation_amount || 0;
    if (/^(clearsky|fair)/.test(tramo.summary?.symbol_code || '')) d.sol += 1;
  }
  const lista = [...dias].filter(([, d]) => d.horas > 0).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, 7).map(([fecha, d]) => ({
    fecha, min: Math.round(Math.min(...d.temps)), max: Math.round(Math.max(...d.temps)),
    estado: d.mm >= 0.5 ? 'lluvia' : d.sol / d.horas >= 0.6 ? 'sol' : 'nublado',
  }));
  return lista.length >= 3 ? { generado: ahora, dias: lista } : null;
};

/** La temperatura de este momento: la del punto del pronóstico más cercano a `ahora`, o null si no hay uno a menos de 2 horas. */
export const temperaturaAhora = (json, ahora) => {
  const cerca = (json?.properties?.timeseries || [])
    .map((p) => ({ lejos: Math.abs(Date.parse(p.time) - ahora), temp: p.data?.instant?.details?.air_temperature }))
    .filter((p) => Number.isFinite(p.temp) && p.lejos < 2 * HORA)
    .sort((a, b) => a.lejos - b.lejos)[0];
  return cerca ? Math.round(cerca.temp) : null;
};
