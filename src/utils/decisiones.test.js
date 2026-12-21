import { describe, expect, it } from 'vitest';
import { decisionPrecioFaltante, explicarDecision, leerPrecio, ordenarCola, validarRespuesta } from './decisiones';

describe('leerPrecio', () => {
  it('entiende miles con punto, coma decimal y signo $', () => {
    expect(leerPrecio('12.500')).toBe(12500);
    expect(leerPrecio('1.250.000')).toBe(1250000);
    expect(leerPrecio('12.500,50')).toBe(12500.5);
    expect(leerPrecio('$ 9800')).toBe(9800);
    expect(leerPrecio('9800.5')).toBe(9800.5);
  });
  it('rechaza vacío, cero, negativos y texto', () => {
    ['', '0', '-5', 'abc', null].forEach((t) => expect(leerPrecio(t)).toBeNull());
  });
});

describe('precio faltante', () => {
  const d = decisionPrecioFaltante({
    clienteId: 'c1', cliente: 'Juan Pérez', productoId: 'p1', producto: 'Bondiola', kg: 12, para: 'la boleta del pedido del 22/12',
  });
  it('explica qué falta, de quién y para qué', () => {
    const e = explicarDecision(d);
    expect(e.titulo).toBe('Falta un precio');
    expect(e.explicacion).toContain('Juan Pérez no tiene precio de Bondiola');
    expect(e.explicacion).toContain('la boleta del pedido del 22/12');
    expect(e.filas).toContainEqual(['Kilos', '12 kg']);
  });
  it('valida el precio y guarda en la ficha por defecto', () => {
    expect(validarRespuesta(d, { precio: '' }).ok).toBe(false);
    expect(validarRespuesta(d, { precio: '12.500' })).toEqual({ ok: true, valor: { precioKg: 12500, guardarEnFicha: true } });
    expect(validarRespuesta(d, { precio: '9000', guardarEnFicha: false }).valor.guardarEnFicha).toBe(false);
  });
});

describe('ordenarCola', () => {
  it('saca repetidas y deja las pospuestas al final', () => {
    const cola = ordenarCola([
      { id: 'a', clave: 'x', creada: '2' },
      { id: 'b', clave: 'x', creada: '3' },
      { id: 'c', clave: 'y', creada: '1' },
      { id: 'd', clave: 'z', creada: '0' },
    ], ['d']);
    expect(cola.map((d) => d.id)).toEqual(['c', 'b', 'd']);
  });
});
