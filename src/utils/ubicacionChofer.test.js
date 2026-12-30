import { describe, it, expect } from 'vitest';
import { debeEnviar, distanciaM, armarPosicion, estadoUbicacion } from './ubicacionChofer';

const A = { lat: -34.6037, lng: -58.3816 };
const cerca = { lat: -34.60372, lng: -58.3816 };
const lejos = { lat: -34.6047, lng: -58.3816 };

describe('cuándo mandar la ubicación', () => {
  it('la primera siempre', () => expect(debeEnviar(null, A)).toBe(true));
  it('no antes de 20 segundos, aunque se haya movido', () => expect(debeEnviar({ ...A, en: 0 }, lejos, 10000)).toBe(false));
  it('pasados 20 s, solo si se movió', () => {
    expect(debeEnviar({ ...A, en: 0 }, cerca, 30000)).toBe(false);
    expect(debeEnviar({ ...A, en: 0 }, lejos, 30000)).toBe(true);
  });
  it('quieto, avisa cada tanto', () => expect(debeEnviar({ ...A, en: 0 }, cerca, 95000)).toBe(true));
  it('mide bien la distancia', () => expect(Math.round(distanciaM(A, lejos))).toBeGreaterThan(100));
});

describe('guardado y estado', () => {
  it('redondea y completa lo que falta', () => {
    const p = armarPosicion({ coords: { latitude: -34.60371234567, longitude: -58.3816, accuracy: 12.7, speed: null, heading: NaN } }, { repartoId: 'r1', fecha: '2026-12-30', chofer: 'a@b.c', nombre: 'Juan' });
    expect(p).toMatchObject({ lat: -34.603712, precision: 13, velocidad: null, rumbo: null, activo: true });
  });
  it('dice si está en vivo o sin señal', () => {
    const ahora = 10 * 60000;
    expect(estadoUbicacion(null).vivo).toBe(false);
    expect(estadoUbicacion({ ts: ahora - 60000 }, ahora)).toEqual({ vivo: true, texto: 'Hace 1 min' });
    expect(estadoUbicacion({ ts: 1 }, ahora).vivo).toBe(false);
    expect(estadoUbicacion({ ts: ahora, activo: false }, ahora).vivo).toBe(false);
  });
});
