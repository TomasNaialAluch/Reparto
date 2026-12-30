import { describe, it, expect } from 'vitest';
import { claveCorte, leerKg, diferencia } from './stockReal';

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
  it('compara con el conteo anterior', () => {
    expect(diferencia(null, 10).dif).toBeNull();
    expect(diferencia(10, 8.5)).toMatchObject({ dif: -1.5 });
    expect(diferencia(10, 10).texto).toBe('Igual que antes');
  });
});
