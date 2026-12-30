import { describe, it, expect } from 'vitest';
import { puedeVerRuta } from './permisosRutas';

describe('puedeVerRuta', () => {
  it('el gerente ve todo', () => expect(puedeVerRuta('/libro-cheques', { esGerente: true })).toBe(true));
  it('quien factura ve facturación y el inicio, no los cheques', () => {
    const q = { permisos: ['facturar'] };
    expect(puedeVerRuta('/facturacion', q)).toBe(true);
    expect(puedeVerRuta('/', q)).toBe(true);
    expect(puedeVerRuta('/libro-cheques', q)).toBe(false);
    expect(puedeVerRuta('/mi-reparto', q)).toBe(false);
  });
  it('el chofer ve el reparto y la hoja del día', () => {
    const q = { permisos: ['reparto'] };
    expect(puedeVerRuta('/mi-reparto', q)).toBe(true);
    expect(puedeVerRuta('/hoy', q)).toBe(true);
    expect(puedeVerRuta('/pedidos', q)).toBe(false);
  });
  it('el asistente del celular es solo para gerentes', () => {
    expect(puedeVerRuta('/celu', { esGerente: true })).toBe(true);
    expect(puedeVerRuta('/celu', { permisos: ['facturar', 'kilos', 'reparto'] })).toBe(false);
  });
  it('sin permisos solo el inicio', () => {
    expect(puedeVerRuta('/', {})).toBe(true);
    expect(puedeVerRuta('/hoy', {})).toBe(false);
  });
});
