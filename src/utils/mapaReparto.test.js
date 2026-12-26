import { describe, expect, it } from 'vitest';
import {
  aHora, proximaFechaDeDia, evaluarViabilidad, kmDeRecorrido, unirBarrios, linkGoogleMaps, ordenarParadas, puntoEnPoligono, resumenRecorrido,
} from './mapaReparto';

const deposito = { lat: -34.6, lng: -58.4 };
const cuadrado = JSON.stringify({ type: 'Polygon', coordinates: [[[-58.5, -34.5], [-58.3, -34.5], [-58.3, -34.7], [-58.5, -34.7], [-58.5, -34.5]]] });

describe('mapaReparto', () => {
  it('sabe si un punto cae dentro de la zona', () => {
    expect(puntoEnPoligono({ lat: -34.6, lng: -58.4 }, cuadrado)).toBe(true);
    expect(puntoEnPoligono({ lat: -34.9, lng: -58.4 }, cuadrado)).toBe(false);
    expect(puntoEnPoligono({ lat: -34.6, lng: -58.4 }, 'no es json')).toBe(false);
  });

  it('ordena las paradas para que el recorrido no sea más largo', () => {
    const a = { lat: -34.6, lng: -58.39 };
    const b = { lat: -34.6, lng: -58.3 };
    const c = { lat: -34.6, lng: -58.35 };
    const orden = ordenarParadas(deposito, [b, a, c]);
    expect(orden).toEqual([a, c, b]);
    expect(kmDeRecorrido(deposito, orden, 1)).toBeLessThanOrEqual(kmDeRecorrido(deposito, [b, a, c], 1));
  });

  it('da hora de llegada a cada parada', () => {
    const r = resumenRecorrido(deposito, [{ lat: -34.6, lng: -58.39 }], { deposito, horaSalida: '08:00' });
    expect(r.llegadas).toHaveLength(1);
    expect(r.llegadas[0] > '08:00').toBe(true);
  });

  const zonas = [{ id: 1, dias: [2], poligono: cuadrado, activa: true }];
  const nuevo = { lat: -34.61, lng: -58.41 };

  it('un pedido cercano, en zona y en día de reparto, es viable', () => {
    const r = evaluarViabilidad({ paradas: [{ lat: -34.6, lng: -58.39 }], nuevo, zonas, diaSemana: 2, cfg: { deposito } });
    expect(r.estado).toBe('viable');
  });

  it('un día que no se reparte en esa zona no es viable y dice qué días sí', () => {
    const r = evaluarViabilidad({ paradas: [], nuevo, zonas, diaSemana: 3, cfg: { deposito } });
    expect(r.estado).toBe('no_viable');
    expect(r.proximosDias).toEqual([2]);
  });

  it('fuera de las zonas dibujadas no es viable', () => {
    expect(evaluarViabilidad({ paradas: [], nuevo: { lat: -35, lng: -58.4 }, zonas, diaSemana: 2, cfg: { deposito } }).estado).toBe('no_viable');
  });

  it('pide revisar si falta el depósito o la ubicación', () => {
    expect(evaluarViabilidad({ paradas: [], nuevo, zonas: [], cfg: {} }).estado).toBe('revisar');
    expect(evaluarViabilidad({ paradas: [], nuevo: {}, zonas: [], cfg: { deposito } }).estado).toBe('revisar');
  });

  it('respeta el máximo de paradas y marca el desvío grande', () => {
    const paradas = [{ lat: -34.6, lng: -58.39 }];
    expect(evaluarViabilidad({ paradas, nuevo, zonas: [], cfg: { deposito, maxParadas: 1 } }).estado).toBe('no_viable');
    expect(evaluarViabilidad({ paradas, nuevo, zonas: [], cfg: { deposito, desvioMaximoMin: 1 } }).estado).toBe('desvio');
  });

  it('arma el link para abrir en Google Maps', () => {
    const url = linkGoogleMaps(deposito, [{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }]);
    expect(url).toContain('destination=3%2C4');
    expect(url).toContain('waypoints=1%2C2');
  });

  it('junta barrios en una sola zona y ubica puntos adentro', () => {
    const cuad = (x) => ({ type: 'Polygon', coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] });
    const uno = unirBarrios([{ geometry: cuad(0) }]);
    expect(uno.type).toBe('Polygon');
    const dos = unirBarrios([{ geometry: cuad(0) }, { geometry: cuad(5) }]);
    expect(dos.type).toBe('MultiPolygon');
    expect(puntoEnPoligono({ lat: 0.5, lng: 5.5 }, dos)).toBe(true);
    expect(puntoEnPoligono({ lat: 0.5, lng: 3 }, dos)).toBe(false);
    expect(unirBarrios([])).toBeNull();
  });

  it('no escribe minutos 60 al redondear', () => {
    expect(aHora(479.7)).toBe('08:00');
    expect(aHora(59.4)).toBe('00:59');
  });

  it('calcula la próxima fecha de un día de la semana', () => {
    const miercoles = new Date(2026, 11, 30); // miércoles 30/12/2026
    expect(proximaFechaDeDia(3, miercoles)).toBe('2026-12-30');
    expect(proximaFechaDeDia(2, miercoles)).toBe('2027-01-05');
    expect(proximaFechaDeDia(1, miercoles)).toBe('2027-01-04');
  });
});
