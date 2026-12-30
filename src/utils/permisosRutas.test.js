import { describe, it, expect } from 'vitest';
import { puedeVerRuta, inicioPara } from './permisosRutas';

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

describe('operario y chofer', () => {
  it('el operario ve sus kilos y no las entregas; el chofer al revés', () => {
    expect(puedeVerRuta('/operario', { permisos: ['kilos'] })).toBe(true);
    expect(puedeVerRuta('/chofer', { permisos: ['kilos'] })).toBe(false);
    expect(puedeVerRuta('/chofer', { permisos: ['chofer'] })).toBe(true);
    expect(puedeVerRuta('/operario', { permisos: ['chofer'] })).toBe(false);
    expect(puedeVerRuta('/pedidos', { permisos: ['chofer'] })).toBe(false);
    expect(puedeVerRuta('/entregas', { permisos: ['chofer'] })).toBe(false);
  });
  it('Pedidos es solo del gerente: el operario tiene su pantalla y la Hoja del día', () => {
    expect(puedeVerRuta('/pedidos', { permisos: ['kilos'] })).toBe(false);
    expect(puedeVerRuta('/hoy', { permisos: ['kilos'] })).toBe(true);
    expect(puedeVerRuta('/pedidos', { esGerente: true })).toBe(true);
  });
  it('el seguimiento de entregas lo ve quien maneja el reparto', () => {
    expect(puedeVerRuta('/entregas', { permisos: ['reparto'] })).toBe(true);
  });
  it('cada uno cae en su pantalla; el gerente en el inicio', () => {
    expect(inicioPara({ permisos: ['chofer'] })).toBe('/chofer');
    expect(inicioPara({ permisos: ['kilos'] })).toBe('/operario');
    expect(inicioPara({ permisos: ['kilos', 'facturar'] })).toBeNull();
    expect(inicioPara({ esGerente: true, permisos: [] })).toBeNull();
    expect(inicioPara({ permisos: ['gerente'] })).toBeNull();
  });
});
