// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Cuentas del mapa de reparto, sin Google: zona de un punto, orden de paradas y si un pedido nuevo entra en el día.
// Son estimaciones en línea recta (con un factor por las calles); Google confirma el trazado real.
// Diseño: README-PEDIDOS-MAPA-ZONAS.md (partes A y B).

// Valores de partida. Se cambian desde la página y quedan en `pedidos_config/mapa_reparto`.
export const CONFIG_MAPA = {
  // Puntos de salida y regreso. Hoy hay uno (el negocio); la lista admite más locales a futuro.
  // Sin lat/lng todavía: se ubican la primera vez que está la clave de Google y quedan guardados.
  depositos: [{ id: 'negocio', nombre: 'El negocio', direccion: 'C. José E. Rodó 6341, CABA' }],
  depositoActivo: 'negocio',
  horaSalida: '08:00',
  horaCorte: '18:00', // los pedidos que entran después cuentan para el día siguiente
  minutosParada: 10,
  maxParadas: 25,
  maxHorasJornada: 8,
  maxKmJornada: 150,
  desvioMaximoMin: 30, // más que esto: "entra, pero que decida una persona"
  velocidadKmH: 25,
  factorCalles: 1.3,
};

export const tienePunto = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng);

/** Ajustes con lo guardado; `deposito` es el punto de salida activo (null si todavía no se ubicó en el mapa). */
export const configMapa = (guardada) => {
  const c = { ...CONFIG_MAPA, ...(guardada || {}) };
  let lista = guardada?.depositos?.length ? guardada.depositos : CONFIG_MAPA.depositos;
  if (!guardada?.depositos?.length && guardada?.deposito) lista = [{ id: 'negocio', nombre: 'El negocio', ...guardada.deposito }];
  const activo = lista.find((d) => d.id === c.depositoActivo) || lista[0];
  return { ...c, depositos: lista, depositoActivo: activo.id, deposito: tienePunto(activo) ? activo : null };
};

const rad = (g) => (g * Math.PI) / 180;

export const kmEntre = (a, b) => {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};


/** Anillo [[lng, lat], …] (como GeoJSON). */
export const puntoEnAnillo = (punto, anillo) => {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if ((yi > punto.lat) !== (yj > punto.lat) && punto.lng < ((xj - xi) * (punto.lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
};

/** Los polígonos se guardan como texto GeoJSON (Polygon o MultiPolygon) porque Firestore no admite listas dentro de listas. */
export const leerPoligono = (texto) => {
  try {
    const g = typeof texto === 'string' ? JSON.parse(texto) : texto;
    return (g?.type === 'Polygon' || g?.type === 'MultiPolygon') && Array.isArray(g.coordinates) ? g : null;
  } catch { return null; }
};

/** Lista de polígonos [anillo exterior, ...huecos] de una geometría leída. */
export const poligonosDe = (g) => (!g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

export const puntoEnPoligono = (punto, poligono) => {
  const g = leerPoligono(poligono);
  if (!g || !tienePunto(punto)) return false;
  return poligonosDe(g).some(([fuera, ...huecos]) => puntoEnAnillo(punto, fuera) && !huecos.some((h) => puntoEnAnillo(punto, h)));
};

/** Barrios elegidos → una sola geometría: un barrio es Polygon, varios son MultiPolygon. */
export const unirBarrios = (barrios) => {
  const polis = barrios.flatMap((b) => poligonosDe(b.geometry));
  if (!polis.length) return null;
  return polis.length === 1 ? { type: 'Polygon', coordinates: polis[0] } : { type: 'MultiPolygon', coordinates: polis };
};

/** Un círculo de `km` alrededor de un punto, como polígono. */
export const circulo = ({ lat, lng }, km, lados = 32) => {
  const pasos = Array.from({ length: lados }, (_, i) => (2 * Math.PI * i) / lados);
  const anillo = pasos.map((a) => [lng + (km / (111.32 * Math.cos(rad(lat)))) * Math.cos(a), lat + (km / 110.57) * Math.sin(a)].map((n) => Math.round(n * 1e6) / 1e6));
  return { type: 'Polygon', coordinates: [[...anillo, anillo[0]]] };
};

/** Zonas activas que contienen el punto. */
export const zonasDelPunto = (punto, zonas) => (zonas || []).filter((z) => z.activa !== false && puntoEnPoligono(punto, z.poligono));

/** Largo de salir, pasar por las paradas en orden y volver (km, ya con el factor de calles). */
export const kmDeRecorrido = (deposito, paradas, factor = 1.3) => {
  if (!tienePunto(deposito) || !paradas.length) return 0;
  const puntos = [deposito, ...paradas, deposito];
  let km = 0;
  for (let i = 1; i < puntos.length; i++) km += kmEntre(puntos[i - 1], puntos[i]);
  return km * factor;
};

/** Mejora el orden: vecino más cercano y después 2-opt. Alcanza para unas decenas de paradas. */
export const ordenarParadas = (deposito, paradas) => {
  if (paradas.length < 2 || !tienePunto(deposito)) return [...paradas];
  const resto = [...paradas];
  let orden = [];
  let actual = deposito;
  while (resto.length) {
    let mejor = 0;
    resto.forEach((p, i) => { if (kmEntre(actual, p) < kmEntre(actual, resto[mejor])) mejor = i; });
    [actual] = resto.splice(mejor, 1);
    orden.push(actual);
  }
  let mejoro = true;
  while (mejoro) {
    mejoro = false;
    for (let i = 0; i < orden.length - 1; i++) {
      for (let j = i + 1; j < orden.length; j++) {
        const candidato = [...orden.slice(0, i), ...orden.slice(i, j + 1).reverse(), ...orden.slice(j + 1)];
        if (kmDeRecorrido(deposito, candidato, 1) < kmDeRecorrido(deposito, orden, 1) - 1e-9) { orden = candidato; mejoro = true; }
      }
    }
  }
  return orden;
};

const aMinutos = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
export const aHora = (min) => {
  const total = Math.round(min);
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** Km, minutos y hora de llegada a cada parada, para el orden dado. */
export const resumenRecorrido = (deposito, paradas, cfg) => {
  const c = configMapa(cfg);
  const km = kmDeRecorrido(deposito, paradas, c.factorCalles);
  const minManejo = (km / c.velocidadKmH) * 60;
  const minTotal = minManejo + paradas.length * c.minutosParada;
  let reloj = aMinutos(c.horaSalida);
  let anterior = deposito;
  const llegadas = paradas.map((p) => {
    reloj += ((kmEntre(anterior, p) * c.factorCalles) / c.velocidadKmH) * 60;
    const llega = reloj;
    reloj += c.minutosParada;
    anterior = p;
    return aHora(llega);
  });
  return { km, minManejo, minTotal, llegadas, vuelta: aHora(aMinutos(c.horaSalida) + minTotal) };
};

/**
 * ¿Entra este pedido en el reparto de ese día? Se mete la parada nueva donde menos alarga el recorrido.
 * Estados: 'viable' | 'desvio' (entra pero que decida una persona) | 'no_viable' | 'revisar' (falta dato).
 */
export const evaluarViabilidad = ({ paradas = [], nuevo, zonas = [], diaSemana, cfg }) => {
  const c = configMapa(cfg);
  if (!tienePunto(c.deposito)) return { estado: 'revisar', motivo: 'Falta cargar de dónde sale el reparto.' };
  if (!tienePunto(nuevo)) return { estado: 'revisar', motivo: 'No se pudo ubicar la dirección en el mapa.' };

  const dibujadas = (zonas || []).filter((z) => z.activa !== false && leerPoligono(z.poligono));
  const zonasPunto = zonasDelPunto(nuevo, zonas);
  if (dibujadas.length) {
    if (!zonasPunto.length) return { estado: 'no_viable', motivo: 'La dirección no cae en ninguna zona dibujada.', zonas: [] };
    if (diaSemana != null && !zonasPunto.some((z) => (z.dias || []).includes(diaSemana))) {
      const dias = [...new Set(zonasPunto.flatMap((z) => z.dias || []))].sort((a, b) => a - b);
      return { estado: 'no_viable', motivo: 'Ese día no se reparte en esa zona.', zonas: zonasPunto, proximosDias: dias };
    }
  }

  const antes = kmDeRecorrido(c.deposito, paradas, c.factorCalles);
  let mejor = null;
  for (let i = 0; i <= paradas.length; i++) {
    const con = [...paradas.slice(0, i), nuevo, ...paradas.slice(i)];
    const km = kmDeRecorrido(c.deposito, con, c.factorCalles);
    if (!mejor || km < mejor.km) mejor = { km, posicion: i };
  }
  const desvioKm = mejor.km - antes;
  const desvioMin = (desvioKm / c.velocidadKmH) * 60 + c.minutosParada;
  const totalMin = (mejor.km / c.velocidadKmH) * 60 + (paradas.length + 1) * c.minutosParada;
  const base = { zonas: zonasPunto, posicion: mejor.posicion, desvioKm, desvioMin, totalKm: mejor.km, totalMin };

  if (paradas.length + 1 > c.maxParadas) return { ...base, estado: 'no_viable', motivo: `Pasa el máximo de ${c.maxParadas} paradas.` };
  if (totalMin > c.maxHorasJornada * 60) return { ...base, estado: 'no_viable', motivo: `La jornada pasaría de ${c.maxHorasJornada} horas.` };
  if (mejor.km > c.maxKmJornada) return { ...base, estado: 'no_viable', motivo: `El recorrido pasaría de ${c.maxKmJornada} km.` };
  if (desvioMin > c.desvioMaximoMin) return { ...base, estado: 'desvio', motivo: `Entra, pero suma unos ${Math.round(desvioMin)} min.` };
  return { ...base, estado: 'viable', motivo: `Entra: suma unos ${Math.round(desvioMin)} min y ${desvioKm.toFixed(1)} km.` };
};

/** Link para seguir el recorrido en el celular (gratis). Google admite unas 9 paradas intermedias por link. */
export const linkGoogleMaps = (deposito, paradas) => {
  if (!tienePunto(deposito) || !paradas.length) return null;
  const q = (p) => `${p.lat},${p.lng}`;
  const medio = paradas.slice(0, -1).slice(0, 9).map(q).join('|');
  const ultimo = paradas.length > 10 ? paradas[9] : paradas[paradas.length - 1];
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('origin', q(deposito));
  url.searchParams.set('destination', q(ultimo));
  url.searchParams.set('travelmode', 'driving');
  if (paradas.length > 1) url.searchParams.set('waypoints', paradas.length > 10 ? paradas.slice(0, 9).map(q).join('|') : medio);
  return url.toString();
};

/** Link para el chofer: desde donde está, por las paradas que faltan, en orden (hasta 10: lo que admite Google por link). */
export const linkDesdeAca = (paradas) => {
  const ps = paradas.filter(tienePunto).slice(0, 10);
  if (!ps.length) return null;
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', `${ps.at(-1).lat},${ps.at(-1).lng}`);
  url.searchParams.set('travelmode', 'driving');
  if (ps.length > 1) url.searchParams.set('waypoints', ps.slice(0, -1).map((p) => `${p.lat},${p.lng}`).join('|'));
  return url.toString();
};

/** Centro aproximado de un barrio (punto medio de su polígono más grande), para usarlo como parada. */
export const centroDeBarrio = (barrio) => {
  const polis = poligonosDe(barrio.geometry);
  const mayor = polis.reduce((m, p) => (p[0].length > (m?.[0].length || 0) ? p : m), null);
  if (!mayor) return null;
  const lngs = mayor[0].map((p) => p[0]);
  const lats = mayor[0].map((p) => p[1]);
  return { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 };
};

const dos = (n) => String(n).padStart(2, '0');
/** Próxima fecha (hoy incluido) que cae en ese día de la semana (1 = lunes … 6 = sábado), como AAAA-MM-DD. */
export const proximaFechaDeDia = (dia, desde = new Date()) => {
  const d = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  d.setDate(d.getDate() + ((dia - d.getDay() + 7) % 7));
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
};
