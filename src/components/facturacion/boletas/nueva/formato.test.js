import { describe, it, expect } from 'vitest';
import { cuandoEs, fechaCorta, haceCuanto, iniciales, preciosEnFicha } from './formato';

describe('textos de la nueva boleta', () => {
  it('fechas en palabras', () => {
    expect(fechaCorta('2026-12-21')).toBe('21/12/2026');
    expect(cuandoEs('2026-12-21', '2026-12-21')).toBe('Hoy, lunes');
    expect(cuandoEs('2026-12-20', '2026-12-21')).toBe('Ayer, domingo');
    expect(cuandoEs('2026-12-17', '2026-12-21')).toBe('Jueves');
    expect(cuandoEs('2027-01-01', '2027-01-02')).toBe('Ayer, viernes');
    expect(haceCuanto('2026-12-20', '2026-12-21')).toBe('Última compra: ayer');
    expect(haceCuanto('2026-12-11', '2026-12-21')).toBe('Última compra: hace 10 días');
    expect(haceCuanto('', '2026-12-21')).toBe('Sin boletas recientes');
  });
  it('iniciales y precios en la ficha', () => {
    expect(iniciales('Casa Sergio')).toBe('CS');
    expect(preciosEnFicha({ precios: { a: { precioKg: 10 }, b: { precioKg: 0 } } })).toBe(1);
  });
});
