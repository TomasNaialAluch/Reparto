import { describe, expect, it } from 'vitest';
import { clienteDeTexto, faltaParaPedido, partirRenglones } from './nuevoPedido';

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

describe('clienteDeTexto', () => {
  const castro = { id: 'c1', nombre: 'Juan Castro', alias: ['El Gordo'] };
  it('vacío o "consumidor final" es Consumidor final', () => {
    expect(clienteDeTexto([castro], '  ')).toMatchObject({ nombre: 'Consumidor final', virtual: true });
    expect(clienteDeTexto([castro], 'consumidor FINAL').sinFicha).toBeUndefined();
  });
  it('un nombre sin ficha queda anotado tal cual', () => {
    expect(clienteDeTexto([castro], ' Emir  Breyague ')).toEqual({ id: null, nombre: 'Emir Breyague', sinFicha: true });
    expect(clienteDeTexto([castro], 'Castro').sinFicha).toBe(true);
  });
  it('si es igual a una ficha (o a su alias), usa la ficha', () => {
    expect(clienteDeTexto([castro], 'juan castro')).toBe(castro);
    expect(clienteDeTexto([castro], 'el gordo')).toBe(castro);
  });
});
