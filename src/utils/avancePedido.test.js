import { describe, expect, it } from 'vitest';
import { avance, etapaDe, sePuedePasarABoleta, sinKilos } from './avancePedido';

const ped = (renglones, extra = {}) => ({ renglones: renglones.map(([texto, hecha, kg], i) => ({ id: `r${i}`, texto, hecha, kg })), ...extra });

describe('avance', () => {
  it('cuenta renglones listos, kilos y porcentaje, sin los avisos del bot', () => {
    const p = ped([['130 kg carre', true, '128,4'], ['12 kg bondiola', true, '13,6'], ['3 pechitos', false, ''], ['⚠ no entendí', false, '']]);
    expect(avance(p)).toEqual({ hechos: 2, total: 3, pesados: 2, kg: 142, pct: 67 });
  });
  it('un pedido sin renglones no rompe', () => {
    expect(avance({})).toEqual({ hechos: 0, total: 0, pesados: 0, kg: 0, pct: 0 });
  });
});

describe('pasar a boleta', () => {
  it('alcanza con un renglón con kilos; avisa los que quedan afuera', () => {
    const p = ped([['carre', true, '10'], ['pechito', false, '']]);
    expect(sePuedePasarABoleta(p)).toBe(true);
    expect(sinKilos(p).map((r) => r.texto)).toEqual(['pechito']);
  });
  it('sin ningún kilo, o con boleta ya hecha, no se puede', () => {
    expect(sePuedePasarABoleta(ped([['carre', false, '']]))).toBe(false);
    expect(sePuedePasarABoleta(ped([['carre', true, '10']], { boletaId: 'b1' }))).toBe(false);
  });
});

describe('etapaDe', () => {
  it('recorre las etapas', () => {
    expect(etapaDe(ped([['a', false, '']])).clave).toBe('pendiente');
    expect(etapaDe(ped([['a', true, '1'], ['b', false, '']])).clave).toBe('preparando');
    expect(etapaDe(ped([['a', true, '1']])).clave).toBe('armado');
    expect(etapaDe(ped([['a', true, '1']], { boletaId: 'b' })).clave).toBe('boleta');
    expect(etapaDe(ped([['a', true, '1']], { estado: 'entregado' })).clave).toBe('entregado');
  });
});
