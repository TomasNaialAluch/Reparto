// Mapa de Google con: zonas (polígonos), paradas numeradas, depósito, línea del recorrido y dibujo con Terra Draw.
// Todo lo que se ve viene por props; el mapa no guarda nada por su cuenta.
import { useEffect, useRef, useState } from 'react';
import { TerraDraw, TerraDrawPolygonMode, TerraDrawSelectMode } from 'terra-draw';
import { TerraDrawGoogleMapsAdapter } from 'terra-draw-google-maps-adapter';
import { cargarGoogleMaps, MAP_ID } from '../../../utils/cargarGoogleMaps';
import { leerPoligono, poligonosDe } from '../../../utils/mapaReparto';

const CENTRO = { lat: -34.6037, lng: -58.3816 };

const chapa = (texto, fondo) => {
  const d = document.createElement('div');
  d.textContent = texto;
  d.style.cssText = `background:${fondo};color:#fff;border:2px solid #fff;border-radius:999px;min-width:26px;height:26px;padding:0 6px;display:flex;align-items:center;justify-content:center;font:700 12px system-ui;box-shadow:0 1px 4px rgba(0,0,0,.4)`;
  return d;
};

/**
 * Props: zonas, puntos [{id,lat,lng,etiqueta,color}], deposito, linea [{lat,lng}], resaltada (zonaId),
 * modo: 'ver' | 'dibujar' | 'editar', editando (zonaId), arrastrable (puntoId),
 * onDibujada(texto), onEditada(zonaId, texto), onPuntoMovido(id, {lat,lng}), onZonaClick(id), onListo (ref con guardarEdicion).
 */
export default function MapaGoogle({
  zonas = [], puntos = [], deposito, linea = [], resaltada, modo = 'ver', editando, arrastrable,
  onDibujada, onEditada, onPuntoMovido, onZonaClick, onPuntoClick, controles,
  barrios, barriosElegidos = [], onBarrioClick, onMapaClick,
}) {
  const caja = useRef(null);
  const [lista, setLista] = useState(null); // { maps, mapa }
  const [falla, setFalla] = useState('');
  const dibujo = useRef(null);
  const objetos = useRef({ zonas: [], puntos: [], linea: null });
  const manos = useRef({});
  manos.current = { onPuntoClick, onDibujada, onEditada, onPuntoMovido, onZonaClick, editando, onBarrioClick, onMapaClick };
  const capaBarrios = useRef(null);

  useEffect(() => {
    let vivo = true;
    cargarGoogleMaps().then(async (maps) => {
      if (!vivo || !caja.current) return;
      const mapa = new maps.Map(caja.current, { center: CENTRO, zoom: 11, mapId: MAP_ID, mapTypeControl: false, streetViewControl: false, fullscreenControl: true });
      await maps.importLibrary('marker');
      maps.event.addListenerOnce(mapa, 'idle', () => { if (vivo) setLista({ maps, mapa }); });
    }).catch((e) => setFalla(e.message === 'sin-clave' ? 'Falta la clave de Google Maps.' : e.message));
    return () => { vivo = false; };
  }, []);

  // Zonas guardadas (la que se está editando se muestra en Terra Draw, no acá)
  useEffect(() => {
    if (!lista) return;
    const { maps, mapa } = lista;
    objetos.current.zonas.forEach((p) => p.setMap(null));
    objetos.current.zonas = zonas.filter((z) => z.id !== editando).map((z) => {
      const g = leerPoligono(z.poligono);
      if (!g) return null;
      const poli = new maps.Polygon({
        map: mapa, clickable: true, zIndex: 1,
        paths: poligonosDe(g).flatMap((p) => p.map((anillo) => anillo.slice(0, -1).map(([lng, lat]) => ({ lat, lng })))),
        strokeColor: z.color || '#6A8899', strokeWeight: z.id === resaltada ? 4 : 2, strokeOpacity: z.activa === false ? 0.3 : 0.9,
        fillColor: z.color || '#6A8899', fillOpacity: z.activa === false ? 0.05 : z.id === resaltada ? 0.3 : 0.18,
      });
      poli.addListener('click', () => manos.current.onZonaClick?.(z.id));
      return poli;
    }).filter(Boolean);
  }, [lista, zonas, resaltada, editando]);

  // Tocar el mapa para sumar una parada (solo mientras la pantalla lo pide)
  useEffect(() => {
    if (!lista || !onMapaClick) return undefined;
    const { maps, mapa } = lista;
    mapa.setOptions({ draggableCursor: 'crosshair' });
    const oyente = mapa.addListener('click', (e) => { if (e.latLng) manos.current.onMapaClick?.({ lat: e.latLng.lat(), lng: e.latLng.lng() }); });
    return () => { oyente.remove(); mapa.setOptions({ draggableCursor: null }); void maps; };
  }, [lista, onMapaClick]);

  // Barrios de Capital: se tocan para elegirlos (modo 'barrios')
  useEffect(() => {
    if (!lista) return undefined;
    const { maps, mapa } = lista;
    if (modo !== 'barrios' || !barrios) return undefined;
    const capa = new maps.Data({ map: mapa });
    capa.addGeoJson({ type: 'FeatureCollection', features: barrios });
    capa.setStyle((f) => {
      const elegido = barriosElegidos.includes(f.getProperty('nombre'));
      return { clickable: true, zIndex: 4, strokeColor: '#0d1b26', strokeWeight: 1, fillColor: elegido ? '#b7892b' : '#6A8899', fillOpacity: elegido ? 0.5 : 0.08 };
    });
    capa.addListener('click', (e) => manos.current.onBarrioClick?.(e.feature.getProperty('nombre')));
    capa.addListener('mouseover', (e) => capa.overrideStyle(e.feature, { fillOpacity: 0.3 }));
    capa.addListener('mouseout', () => capa.revertStyle());
    capaBarrios.current = capa;
    return () => { capa.setMap(null); capaBarrios.current = null; };
  }, [lista, modo, barrios, barriosElegidos]);

  // Depósito y paradas
  useEffect(() => {
    if (!lista) return;
    const { maps, mapa } = lista;
    objetos.current.puntos.forEach((m) => { m.map = null; });
    const todos = [
      ...(deposito ? [{ id: '_deposito', ...deposito, etiqueta: '⌂', color: '#0d1b26' }] : []),
      ...puntos,
    ];
    objetos.current.puntos = todos.map((p) => {
      const m = new maps.marker.AdvancedMarkerElement({
        map: mapa, position: { lat: p.lat, lng: p.lng }, content: chapa(p.etiqueta, p.color || '#3a5060'),
        gmpDraggable: p.id === arrastrable, title: p.titulo || '', zIndex: p.id === '_deposito' ? 5 : 3,
      });
      m.addListener('click', () => manos.current.onPuntoClick?.(p.id));
      if (p.id === arrastrable) {
        m.addListener('dragend', () => manos.current.onPuntoMovido?.(p.id, { lat: m.position.lat, lng: m.position.lng }));
      }
      return m;
    });
    if (todos.length === 1 && !arrastrable) {
      mapa.setCenter({ lat: todos[0].lat, lng: todos[0].lng });
      mapa.setZoom(14);
    } else if (todos.length && !arrastrable) {
      const b = new maps.LatLngBounds();
      todos.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
      mapa.fitBounds(b, 60);
    } else if (arrastrable) {
      const p = todos.find((x) => x.id === arrastrable);
      if (p) { mapa.panTo({ lat: p.lat, lng: p.lng }); mapa.setZoom(Math.max(mapa.getZoom(), 16)); }
    }
  }, [lista, puntos, deposito, arrastrable]);

  // Línea del recorrido
  useEffect(() => {
    if (!lista) return;
    objetos.current.linea?.setMap(null);
    objetos.current.borde?.setMap(null);
    // Dorado de la marca con un borde fino azul oscuro, para que no se confunda con las avenidas amarillas.
    objetos.current.borde = linea.length > 1
      ? new lista.maps.Polyline({ map: lista.mapa, path: linea, strokeColor: '#0f2336', strokeWeight: 8, strokeOpacity: 0.9, zIndex: 2 })
      : null;
    objetos.current.linea = linea.length > 1
      ? new lista.maps.Polyline({ map: lista.mapa, path: linea, strokeColor: '#b7892b', strokeWeight: 4, strokeOpacity: 1, zIndex: 3 })
      : null;
  }, [lista, linea]);

  // Dibujo: Terra Draw encendido solo mientras se dibuja o se edita una forma
  useEffect(() => {
    if (!lista || modo === 'ver' || modo === 'barrios') return undefined;
    const { maps, mapa } = lista;
    const draw = new TerraDraw({
      adapter: new TerraDrawGoogleMapsAdapter({ lib: maps, map: mapa, coordinatePrecision: 6 }),
      modes: [
        new TerraDrawPolygonMode(),
        new TerraDrawSelectMode({ flags: { polygon: { feature: { draggable: true, coordinates: { midpoints: true, draggable: true, deletable: true } } } } }),
      ],
    });
    dibujo.current = draw;
    // El adaptador de Google necesita que el mapa termine de dibujar antes de aceptar formas (evento "ready").
    draw.on('ready', () => {
      if (modo === 'dibujar') {
        draw.setMode('polygon');
        draw.on('finish', (id) => {
          const f = draw.getSnapshotFeature(id);
          if (f?.geometry?.type === 'Polygon') manos.current.onDibujada?.(JSON.stringify(f.geometry));
          draw.removeFeatures([id]);
        });
      } else {
        const z = zonas.find((x) => x.id === manos.current.editando);
        const g = leerPoligono(z?.poligono);
        if (g) {
          const id = crypto.randomUUID();
          draw.addFeatures([{ id, type: 'Feature', geometry: g, properties: { mode: 'polygon' } }]);
          draw.setMode('select');
          draw.selectFeature(id);
          draw.on('finish', (fid) => {
            const f = draw.getSnapshotFeature(fid);
            if (f?.geometry?.type === 'Polygon') manos.current.onEditada?.(manos.current.editando, JSON.stringify(f.geometry));
          });
        }
      }
    });
    draw.start();
    return () => { try { draw.stop(); } catch { /* el mapa ya se fue */ } dibujo.current = null; };
    // zonas no va en la lista a propósito: si cambia mientras se edita, no hay que reiniciar el dibujo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lista, modo, editando]);

  return (
    <div style={{ position: 'relative', minHeight: 420, height: '100%', borderRadius: 4, overflow: 'hidden', background: '#e8edf0' }}>
      <div ref={caja} style={{ position: 'absolute', inset: 0 }} />
      {falla && <p role="alert" style={{ position: 'absolute', inset: 0, margin: 0, padding: 16, color: '#991b1b' }}>{falla}</p>}
      {controles && <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>{controles}</div>}
    </div>
  );
}

