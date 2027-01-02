// El mapa de la camioneta con los colores de La Trinidad, sobre Google Maps. Lo usan Entregas (Mi Reparto) y la cuenta del
// cliente (repo Latrinidadcortes). Los colores van acá y no en la consola de Google: por eso el mapa se crea SIN Map ID
// (con Map ID, Google ignora `styles`) y la camioneta es una capa propia, no un marcador avanzado.
const AZUL = '#0f2336';

const pintar = (featureType, elementType, ...stylers) => ({ featureType, elementType, stylers });
/** Calles y nombres bien legibles; sin comercios ni transporte, que distraen. */
export const ESTILO_MAPA = [
  pintar('all', 'labels.icon', { visibility: 'off' }),
  pintar('all', 'labels.text.fill', { color: AZUL }),
  pintar('all', 'labels.text.stroke', { color: '#ffffff' }, { weight: 4 }),
  pintar('landscape', 'geometry', { color: '#e6ecf1' }),
  pintar('poi', 'labels', { visibility: 'off' }),
  pintar('poi', 'geometry', { color: '#dde5eb' }),
  pintar('poi.park', 'geometry', { color: '#d3e5d8' }),
  pintar('transit', 'all', { visibility: 'off' }),
  pintar('road', 'geometry.fill', { color: '#ffffff' }),
  pintar('road', 'geometry.stroke', { color: '#c5cfd8' }),
  pintar('road.arterial', 'geometry.fill', { color: '#cfe3f0' }),
  pintar('road.highway', 'geometry.fill', { color: '#8fbad6' }),
  pintar('road.highway', 'geometry.stroke', { color: '#6a9cbd' }),
  pintar('water', 'geometry', { color: '#a9dcf7' }),
];

const CAMION = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6h11v11h-11z"/><path d="M13.5 10h4l4 3.5V17h-8"/><circle cx="7" cy="18" r="2" fill="#0f2336"/><circle cx="17" cy="18" r="2" fill="#0f2336"/></svg>';

const dibujoCamioneta = () => {
  const d = document.createElement('div');
  d.title = 'La camioneta';
  d.style.cssText = `position:absolute;width:52px;height:52px;margin:-26px 0 0 -26px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:3px solid #fff;border-radius:50%;background:${AZUL};box-shadow:0 0 0 12px rgba(43,116,163,.25),0 3px 10px rgba(15,35,54,.45)`;
  d.innerHTML = CAMION;
  return d;
};

/**
 * Crea el mapa en `caja` con la camioneta en `punto` ({ lat, lng }). `maps` es google.maps ya cargado.
 * Devuelve { mover(punto), viva(si) }: `viva(false)` la muestra apagada (última posición conocida).
 */
export const crearMapaCamioneta = (maps, caja, punto, opciones = {}) => {
  const mapa = new maps.Map(caja, {
    center: punto, zoom: 15, minZoom: 10, styles: ESTILO_MAPA, backgroundColor: '#e6ecf1', clickableIcons: false,
    disableDefaultUI: true, zoomControl: true, ...opciones,
  });
  let donde = punto;
  const dibujo = dibujoCamioneta();
  const capa = new maps.OverlayView();
  capa.onAdd = () => capa.getPanes().floatPane.append(dibujo);
  capa.onRemove = () => dibujo.remove();
  capa.draw = () => {
    const p = capa.getProjection()?.fromLatLngToDivPixel(new maps.LatLng(donde));
    if (p) { dibujo.style.left = `${p.x}px`; dibujo.style.top = `${p.y}px`; }
  };
  capa.setMap(mapa);
  return {
    mover: (nuevo) => {
      if (nuevo.lat === donde.lat && nuevo.lng === donde.lng) return;
      donde = { lat: nuevo.lat, lng: nuevo.lng };
      capa.draw();
      // Si la persona está mirando otra parte y la camioneta sigue en pantalla, no se le mueve el mapa.
      if (!mapa.getBounds()?.contains(donde)) mapa.panTo(donde);
    },
    viva: (si) => { dibujo.style.filter = si ? '' : 'grayscale(1) opacity(.65)'; },
  };
};
