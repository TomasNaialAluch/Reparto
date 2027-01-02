// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { crearMapaCamioneta } from './mapaCamioneta';

// Google Maps de mentira: lo mínimo que usa el mapa.
const armar = () => {
  const mapa = { panTo: vi.fn(), getBounds: () => ({ contains: (p) => Math.abs(p.lat + 34) < 1 }) };
  let opciones;
  const maps = {
    Map: function Map(_, o) { opciones = o; return mapa; },
    LatLng: function LatLng(p) { Object.assign(this, p); },
    OverlayView: class { setMap() { this.onAdd(); this.draw(); } getPanes() { return { floatPane: { append() {} } }; } getProjection() { return { fromLatLngToDivPixel: (p) => ({ x: p.lng, y: p.lat }) }; } },
  };
  return { mapa, maps, opciones: () => opciones };
};
let dibujo;
beforeEach(() => { dibujo = { style: {} }; vi.stubGlobal('document', { createElement: () => dibujo }); });

describe('mapa de la camioneta', () => {
  it('usa nuestros colores y no un Map ID (con Map ID Google los ignora)', () => {
    const g = armar(); crearMapaCamioneta(g.maps, {}, { lat: -34, lng: -58 });
    expect(g.opciones().styles.length).toBeGreaterThan(5);
    expect(g.opciones().mapId).toBeUndefined();
  });
  it('la camioneta se mueve, y el mapa solo la sigue si se fue de la pantalla', () => {
    const g = armar(); const m = crearMapaCamioneta(g.maps, {}, { lat: -34, lng: -58 });
    m.mover({ lat: -34.5, lng: -58.2 });
    expect([dibujo.style.left, dibujo.style.top]).toEqual(['-58.2px', '-34.5px']);
    expect(g.mapa.panTo).not.toHaveBeenCalled();
    m.mover({ lat: -36, lng: -58 });
    expect(g.mapa.panTo).toHaveBeenCalledWith({ lat: -36, lng: -58 });
  });
  it('sin señal se ve apagada', () => {
    const g = armar(); const m = crearMapaCamioneta(g.maps, {}, { lat: -34, lng: -58 });
    m.viva(false); expect(dibujo.style.filter).toContain('grayscale');
    m.viva(true); expect(dibujo.style.filter).toBe('');
  });
});
