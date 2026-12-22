import { describe, it, expect } from 'vitest';
import { leerFecha, leerPlanilla, clasificar, normalizarBanco, normalizarLibrador, fechaCorte } from './importarCheques';

const d = (y, m, dia) => new Date(y, m - 1, dia);
const ENC = ['N', 'Entrada', 'Librador', 'Banco', 'Nro', 'FCheque', 'Importe', 'Salida', 'Endosado'];

describe('fechas', () => {
  it('arregla lo evidente y deja vacío lo dudoso', () => {
    expect(leerFecha('27/08/0204').fecha).toBe('2024-08-27');
    expect(leerFecha(5112026).fecha).toBe('2026-11-05');
    expect(leerFecha('27/17/204').fecha).toBe('');
    expect(leerFecha(d(6693279, 1, 1)).fecha).toBe('');
  });
});

describe('nombres', () => {
  it('unifica errores de tipeo', () => {
    expect(normalizarBanco('Credicopp')).toBe('Credicoop');
    expect(normalizarBanco('sANTANDER')).toBe('Santander');
    expect(normalizarLibrador('MAdero Tango ')).toBe('Madero Tango');
    expect(normalizarLibrador('eeuu')).toBe('EEUU');
  });
});

describe('planilla', () => {
  const filas = [
    ENC,
    ['Agrupados hasta', d(2026, 1, 1), '-', '-', '-', '-', '-', '-', '-'],
    [1, d(2026, 5, 1), 'Roque', 'Galicia', 10, d(2026, 5, 5), 1000, d(2026, 5, 2), 'Tito'],
    [2, d(2026, 8, 1), 'Roque', 'Galicia', 11, d(2026, 9, 5), 2000, 'Tito', d(2026, 8, 3)],
    [3, '"', '"', '"', 12, d(2026, 9, 6), '"', null, null],
    [4, d(2026, 9, 1), 'Yahia', 'Credicoop', 13, d(2026, 9, 6), null, null, null],
  ];
  it('filtra por fecha de entrada, completa comillas y acomoda salida/endosado', () => {
    const r = leerPlanilla(filas, { desde: d(2026, 6, 22) });
    expect(r.map((c) => c.numero)).toEqual([2, 3, 4]);
    expect(r[0].endosadoA).toBe('Tito');
    expect(r[0].fechaSalida).toBe('2026-08-03');
    expect(r[1].librador).toBe('Roque');
    expect(r[1].importe).toBe(2000);
  });
  it('clasifica contra el libro', () => {
    const r = leerPlanilla(filas, { desde: d(2026, 6, 22) });
    const { nuevos, yaCargados, revisar } = clasificar(r, [{ numero: 3, banco: 'Galicia', nroCheque: '11' }]);
    expect(yaCargados.map((c) => c.nroCheque)).toEqual(['11']);
    expect(nuevos.map((c) => c.nroCheque)).toEqual(['12']);
    expect(nuevos[0].numero).toBe(4); // el 3 ya estaba usado
    expect(revisar.map((c) => c.nroCheque)).toEqual(['13']);
  });
  it('fecha de corte a 6 meses', () => {
    expect(fechaCorte(d(2026, 12, 22), 6)).toEqual(d(2026, 6, 22));
  });
});
