// Fuentes de la página Noticias: todas públicas y sin clave. Dólar, riesgo país y acciones dejan
// consultarse desde el navegador; los diarios y Boca pasan por la función portalNoticias (CORS).
const PORTAL =
  import.meta.env.VITE_NOTICIAS_URL ||
  'https://southamerica-east1-mireparto-14d64.cloudfunctions.net/portalNoticias';

const pedir = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

export const traerPortal = async () => {
  const d = await pedir(PORTAL);
  if (!d.noticias && !d.boca) throw new Error('sin datos');
  return d;
};

const CASAS = { oficial: 'Oficial', blue: 'Blue', bolsa: 'MEP', tarjeta: 'Tarjeta' };

export const traerDolar = async () => {
  const d = await pedir('https://dolarapi.com/v1/dolares');
  const filas = Object.entries(CASAS)
    .map(([casa, nombre]) => {
      const c = d.find((x) => x.casa === casa);
      return c && { nombre, compra: c.compra, venta: c.venta, fecha: c.fechaActualizacion };
    })
    .filter(Boolean);
  if (!filas.length) throw new Error('sin datos');
  return filas;
};

const ACCIONES = { YPF: 'YPF', GGAL: 'Galicia', BMA: 'Macro', PAM: 'Pampa Energía' };

// Cada dato se pide por separado: si uno falla, se muestran los demás.
export const traerMercados = async () => {
  const [riesgo, adrs] = await Promise.allSettled([
    pedir('https://api.argentinadatos.com/v1/finanzas/indices/riesgo-pais/ultimo'),
    pedir('https://data912.com/live/usa_adrs'),
  ]);
  const datos = {
    riesgo: riesgo.status === 'fulfilled' ? riesgo.value : null,
    acciones:
      adrs.status === 'fulfilled'
        ? Object.entries(ACCIONES)
            .map(([simbolo, nombre]) => {
              const a = adrs.value.find((x) => x.symbol === simbolo);
              return a && { nombre, precio: a.c, cambio: a.pct_change };
            })
            .filter(Boolean)
        : [],
  };
  if (!datos.riesgo && !datos.acciones.length) throw new Error('sin datos');
  return datos;
};
