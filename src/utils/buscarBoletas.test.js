import { describe, expect, it } from 'vitest';
import { coincideBoleta, leerMontoBuscado } from './buscarBoletas';

const b = { clienteNombre: 'Consumidor final', total: 1210500 };
describe('coincideBoleta', () => {
  it('por cliente, sin importar mayúsculas ni tildes', () => {
    expect(coincideBoleta(b, 'consumidor')).toBe(true);
    expect(coincideBoleta(b, 'Aquino')).toBe(false);
  });
  it('por monto escrito de cualquier forma', () => {
    ['1210500', '1.210.500', '$1.210.500,00', '$ 1.210.500', '1.210.500,0'].forEach((t) => expect(coincideBoleta(b, t)).toBe(true));
  });
  it('por una parte del monto', () => {
    ['1.210', '2105', '1210', '500'].forEach((t) => expect(coincideBoleta(b, t)).toBe(true));
  });
  it('un monto distinto no coincide, ni centavos distintos', () => {
    expect(coincideBoleta(b, '999')).toBe(false);
    expect(coincideBoleta(b, '1.210.500,50')).toBe(false);
    expect(coincideBoleta({ clienteNombre: 'X', total: 288000.5 }, '288.000,50')).toBe(true);
  });
  it('vacío coincide con todo', () => {
    expect(coincideBoleta(b, '  ')).toBe(true);
  });
});

describe('leerMontoBuscado', () => {
  it('no toma un nombre por monto', () => {
    expect(leerMontoBuscado('Castro')).toBeNull();
    expect(leerMontoBuscado('$1.210,5')).toEqual({ enteros: '1210', centavos: '5' });
  });
});
