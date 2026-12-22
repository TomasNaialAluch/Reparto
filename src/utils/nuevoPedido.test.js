import { describe, expect, it } from 'vitest';
import { faltaParaPedido, partirRenglones } from './nuevoPedido';

describe('partirRenglones', () => {
  it('corta por coma con espacio, renglón nuevo y punto y coma', () => {
    expect(partirRenglones('130 kg de carre, 12 kg de bondiola\n3 pechitos; 2 paletas')).toEqual(['130 kg de carre', '12 kg de bondiola', '3 pechitos', '2 paletas']);
  });
  it('no corta los decimales con coma y saca viñetas', () => {
    expect(partirRenglones('12,5 kg de bondiola\n- 3 pechitos')).toEqual(['12,5 kg de bondiola', '3 pechitos']);
  });
  it('ignora vacíos', () => {
    expect(partirRenglones('  \n , ')).toEqual([]);
  });
});

describe('faltaParaPedido', () => {
  it('pide cliente y renglones', () => {
    expect(faltaParaPedido(null, 'carre')).toMatch(/cliente/);
    expect(faltaParaPedido({ nombre: 'Castro' }, ' ')).toMatch(/renglón/);
    expect(faltaParaPedido({ nombre: 'Castro' }, '10 kg carre')).toBe('');
  });
});
