import { describe, it, expect } from 'vitest';
import { ordenarCheques } from './ordenarCheques';

const L = [
  { id: 'a', numero: 2, importe: 500, fechaCheque: '2026-02-01', nroCheque: '10', banco: 'galicia' },
  { id: 'b', numero: 10, importe: 1000, fechaCheque: '', nroCheque: '9', banco: 'Santander' },
  { id: 'c', numero: 1, importe: undefined, fechaCheque: '2026-01-05', nroCheque: 'x1', banco: '' },
];
const ids = (l) => l.map((c) => c.id).join('');

describe('ordenarCheques', () => {
  it('importes y números por valor, vacíos al final en ambos sentidos', () => {
    expect(ids(ordenarCheques(L, { col: 'importe', dir: 'asc' }))).toBe('abc');
    expect(ids(ordenarCheques(L, { col: 'importe', dir: 'desc' }))).toBe('bac');
    expect(ids(ordenarCheques(L, { col: 'numero', dir: 'asc' }))).toBe('cab');
  });
  it('fechas y bancos sin distinguir mayúsculas; vacíos al final', () => {
    expect(ids(ordenarCheques(L, { col: 'fechaCheque', dir: 'asc' }))).toBe('cab');
    expect(ids(ordenarCheques(L, { col: 'banco', dir: 'asc' }))).toBe('abc');
  });
  it('N° de cheque numérico (9 antes que 10)', () => {
    expect(ids(ordenarCheques(L, { col: 'nroCheque', dir: 'asc' }))[0]).toBe('b');
  });
});
