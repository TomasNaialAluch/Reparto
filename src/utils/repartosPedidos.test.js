import { describe, expect, it } from 'vitest';
import { cuentaPorReparto, nombreReparto, proximoNumero } from './repartosPedidos';

describe('repartos de pedidos', () => {
  it('numera solo, sin repetir aunque se borre uno', () => {
    expect(proximoNumero([])).toBe(1);
    expect(proximoNumero([{ numero: 1 }, { numero: 3 }])).toBe(4);
  });
  it('arma el nombre con la descripción opcional', () => {
    expect(nombreReparto({ numero: 2 })).toBe('Reparto 2');
    expect(nombreReparto({ numero: 2, descripcion: 'A la ciudad' })).toBe('Reparto 2 · A la ciudad');
  });
  it('cuenta los pedidos de cada reparto y los que no tienen', () => {
    const repartos = [{ id: 'a' }, { id: 'b' }];
    const c = cuentaPorReparto([{ repartoId: 'a' }, { repartoId: 'a' }, {}, { repartoId: 'borrado' }], repartos);
    expect(c).toEqual({ a: 2, b: 0, sin: 2 });
  });
});
