// Carga Google Maps una sola vez. La clave sale de VITE_GOOGLE_MAPS_API_KEY (archivo .env.local, nunca al repositorio).
// Sin clave no se carga nada: la página muestra los pasos para conseguirla.
export const CLAVE_MAPS = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || import.meta.env.PUBLIC_GOOGLE_MAPS_API_KEY || ''; // PUBLIC_: en la página de La Trinidad
// Los marcadores avanzados piden un Map ID; DEMO_MAP_ID sirve para probar.
export const MAP_ID = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID';

let promesa = null;

export const cargarGoogleMaps = () => {
  if (!CLAVE_MAPS) return Promise.reject(new Error('sin-clave'));
  if (promesa) return promesa;
  promesa = new Promise((resolve, reject) => {
    window.__iniciarGoogleMaps = () => resolve(window.google.maps);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(CLAVE_MAPS)}&v=weekly&loading=async&language=es&region=AR&libraries=marker,geocoding,routes,places&callback=__iniciarGoogleMaps`;
    s.async = true;
    s.onerror = () => { promesa = null; reject(new Error('No se pudo cargar Google Maps.')); };
    document.head.appendChild(s);
  });
  return promesa;
};

/** Dirección → { lat, lng }. Se usa UNA vez por dirección y el resultado se guarda en la ficha. */
export const ubicarDireccion = async (direccion) => {
  const maps = await cargarGoogleMaps();
  const { Geocoder } = await maps.importLibrary('geocoding');
  const { results } = await new Geocoder().geocode({ address: direccion, region: 'AR' });
  const r = results?.[0];
  if (!r) return null;
  return { lat: r.geometry.location.lat(), lng: r.geometry.location.lng(), texto: r.formatted_address };
};

/** Recorrido por calles con el orden más corto. Devuelve { orden (índices de paradas), path, km, minutos }. */
export const calcularRecorrido = async (deposito, paradas, { optimizar }) => {
  const maps = await cargarGoogleMaps();
  const { Route } = await maps.importLibrary('routes');
  const pt = (p) => ({ lat: p.lat, lng: p.lng });
  const { routes } = await Route.computeRoutes({
    origin: pt(deposito), destination: pt(deposito), intermediates: paradas.map(pt),
    travelMode: 'DRIVING', optimizeWaypointOrder: optimizar && paradas.length > 1,
    fields: ['path', 'distanceMeters', 'durationMillis', 'optimizedIntermediateWaypointIndices', 'legs'],
  });
  const r = routes?.[0];
  if (!r) return null;
  return {
    orden: r.optimizedIntermediateWaypointIndices?.length ? r.optimizedIntermediateWaypointIndices : paradas.map((_, i) => i),
    // Según la versión, cada punto trae lat/lng como número o como función.
    path: (r.path || []).map((p) => ({ lat: typeof p.lat === 'function' ? p.lat() : p.lat, lng: typeof p.lng === 'function' ? p.lng() : p.lng })),
    km: (r.distanceMeters || 0) / 1000,
    minutos: (r.durationMillis || 0) / 60000,
    // Minutos de manejo de cada tramo, en el orden final: salida→1, 1→2, …, última→salida.
    tramosMin: (r.legs || []).map((l) => (l.durationMillis || 0) / 60000),
  };
};

/** Sugerencias de direcciones y lugares de Google (Places New), pensadas para Argentina. */
export const buscarLugares = async (texto, token, cerca) => {
  const maps = await cargarGoogleMaps();
  const { AutocompleteSuggestion } = await maps.importLibrary('places');
  const pedido = { input: texto, includedRegionCodes: ['ar'], language: 'es', sessionToken: token };
  if (cerca) pedido.locationBias = { center: { lat: cerca.lat, lng: cerca.lng }, radius: 50000 };
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions(pedido);
  return (suggestions || []).filter((s) => s.placePrediction).slice(0, 5).map((s) => ({
    texto: s.placePrediction.mainText?.text || s.placePrediction.text.text,
    detalle: s.placePrediction.secondaryText?.text || '',
    prediccion: s.placePrediction,
  }));
};

/** Elegida una sugerencia, trae su punto en el mapa. */
export const puntoDeLugar = async (prediccion) => {
  const lugar = prediccion.toPlace();
  await lugar.fetchFields({ fields: ['location', 'formattedAddress'] });
  return { lat: lugar.location.lat(), lng: lugar.location.lng(), direccion: lugar.formattedAddress || '' };
};

export const nuevoTokenBusqueda = async () => {
  const maps = await cargarGoogleMaps();
  const { AutocompleteSessionToken } = await maps.importLibrary('places');
  return new AutocompleteSessionToken();
};
