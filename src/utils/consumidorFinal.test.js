import { describe, expect, it } from 'vitest';
import { consumidorFinalDe, esConsumidorFinal } from './consumidorFinal';

describe('consumidorFinalDe', () => {
  it('usa la ficha que ya existe, sin importar mayúsculas ni tildes', () => {
    const ficha = { id: 'cf1', nombre: 'CONSUMIDOR  final' };
    expect(consumidorFinalDe([{ id: 'a', nombre: 'Aquino' }, ficha])).toBe(ficha);
  });
  it('si no hay ficha, devuelve uno virtual sin id', () => {
    const cf = consumidorFinalDe([{ id: 'a', nombre: 'Aquino' }]);
    expect(cf).toMatchObject({ id: null, nombre: 'Consumidor final', virtual: true });
  });
  it('reconoce el nombre', () => {
    expect(esConsumidorFinal({ nombre: 'consumidor final' })).toBe(true);
    expect(esConsumidorFinal({ nombre: 'Final Castro' })).toBe(false);
  });
});
