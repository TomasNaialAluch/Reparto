import { describe, it, expect } from 'vitest';
import { claveCorte, leerKg, pareceRaro } from './stockReal';

describe('stock real', () => {
  it('clave del corte sin tildes ni espacios', () => expect(claveCorte('Asado Tira')).toBe('asado-tira'));
  it('lee kilos con coma o punto, y acepta 0', () => {
    expect(leerKg('12,5').kg).toBe(12.5);
    expect(leerKg('12.5').kg).toBe(12.5);
    expect(leerKg('0').kg).toBe(0);
  });
  it('rechaza lo que no sirve', () => {
    expect(leerKg('').error).toBeTruthy();
    expect(leerKg('abc').error).toBeTruthy();
    expect(leerKg('-3').error).toBeTruthy();
    expect(leerKg('99999').error).toBeTruthy();
  });
  it('duda de los errores de dedo, no de lo normal', () => {
    expect(pareceRaro(285, 28)).toBe(true);
    expect(pareceRaro(2.8, 28)).toBe(true);
    expect(pareceRaro(31.5, 28)).toBe(false);
    expect(pareceRaro(285, null)).toBe(false);
    expect(pareceRaro(0, 28)).toBe(false);
  });
});
