import { describe, expect, it } from 'vitest';
import { datosComprobante, kilos, numeroDeBoleta, paginar, pesos } from './comprobanteNoFiscal';

const boleta = { id: 'QXrYpEqov51Fyl4w3vGk', clienteNombre: 'Consumidor final', fecha: '2026-12-22', total: 1210500,
  renglones: [{ producto: 'Carre', kg: 150, precioKg: 7200, subtotal: 1080000 }, { producto: 'Bondiola', kg: 15, precioKg: 8700, subtotal: 130500 }] };

describe('datosComprobante', () => {
  it('arma las filas, la fecha y el total de la boleta', () => {
    const d = datosComprobante(boleta);
    expect(d.filas).toHaveLength(2);
    expect(d.fecha).toBe('22/12/2026');
    expect(d.total).toBe(1210500);
    expect(d.numero).toBe('Fyl4w3vGK'.slice(-6).toUpperCase());
  });
  it('sin saldo confiable no muestra saldo', () => {
    expect(datosComprobante(boleta).saldo).toBeNull();
    expect(datosComprobante(boleta, { saldo: { anterior: 100, actual: 200 } }).saldo).toEqual({ anterior: 100, actual: 200 });
    expect(datosComprobante(boleta, { saldo: { anterior: NaN, actual: 5 } }).saldo).toBeNull();
  });
  it('una boleta de Mi Reparto (solo monto) sale con un renglón "Venta"', () => {
    const d = datosComprobante({ id: 'x1', clienteNombre: 'A', fecha: '2026-12-01', total: 5000, renglones: [] });
    expect(d.filas).toEqual([{ producto: 'Venta', kg: null, precioKg: null, importe: 5000 }]);
  });
});

describe('formato', () => {
  it('pesos y kilos en formato argentino', () => {
    expect(pesos(1210500)).toBe('$ 1.210.500,00');
    expect(pesos(1234.5)).toBe('$ 1.234,50');
    expect(kilos(8.4)).toBe('8,40');
  });
});

describe('paginar', () => {
  const f = (n) => Array.from({ length: n }, (_, i) => ({ i }));
  it('una hoja si entran', () => { expect(paginar(f(6))).toHaveLength(1); expect(paginar(f(14))).toHaveLength(1); });
  it('si no entran, la primera lleva menos y el resto se reparte', () => {
    const h = paginar(f(22));
    expect(h.map((x) => x.length)).toEqual([11, 11]);
    expect(paginar(f(40)).map((x) => x.length)).toEqual([11, 15, 14]);
  });
});
