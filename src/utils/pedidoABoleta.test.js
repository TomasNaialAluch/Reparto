import { describe, expect, it } from 'vitest';
import { faltaPrecio, faltaProducto, filasDeBoleta, renglonesFinales, totalDeFilas, unirRepetidos } from './pedidoABoleta';

const productos = [
  { id: 'carre', descripcion: 'Carré', alias: [] },
  { id: 'bondiola', descripcion: 'Bondiola', alias: [] },
  { id: 'pechito', descripcion: 'Pechito', alias: [] },
];
const pedido = {
  id: 'p1', cliente: 'Carnicería Castro',
  renglones: [
    { id: 'a', texto: '130 kg de carre', hecha: true, kg: '128,4' },
    { id: 'b', texto: '12 kg de bondiola', hecha: true, kg: '13,6' },
    { id: 'c', texto: '3 pechitos', hecha: false, kg: '' },
    { id: 'd', texto: '⚠ no entendí', hecha: false, kg: '' },
  ],
};
const ficha = { id: 'c1', nombre: 'Carnicería Castro', precios: { carre: { precioKg: 7600 }, bondiola: { precioKg: 9000 } } };

describe('filasDeBoleta', () => {
  it('usa los kilos pesados, reconoce el producto y toma el precio de la ficha', () => {
    const { filas, afuera } = filasDeBoleta(pedido, productos, ficha);
    expect(filas.map((f) => [f.productoId, f.kg, f.precioKg])).toEqual([['carre', '128,4', '7600'], ['bondiola', '13,6', '9000']]);
    expect(afuera).toEqual(['3 pechitos']);
  });
  it('si la ficha no tiene el precio, queda para pedirlo', () => {
    const sinPrecios = { id: 'c2', nombre: 'Otro' };
    const { filas } = filasDeBoleta(pedido, productos, sinPrecios);
    expect(faltaPrecio(filas)).toHaveLength(2);
    expect(faltaProducto(filas)).toHaveLength(0);
  });
});

describe('total y renglones finales', () => {
  it('suma kilos × precio y arma los renglones a guardar', () => {
    const { filas } = filasDeBoleta(pedido, productos, ficha);
    expect(totalDeFilas(filas).total).toBeCloseTo(128.4 * 7600 + 13.6 * 9000, 2);
    expect(renglonesFinales(filas, (id) => id)).toEqual([
      { producto: 'carre', productoId: 'carre', kg: 128.4, precioKg: 7600 },
      { producto: 'bondiola', productoId: 'bondiola', kg: 13.6, precioKg: 9000 },
    ]);
  });
  it('une dos renglones del mismo producto', () => {
    const u = unirRepetidos([{ productoId: 'carre', kg: '10', precioKg: '7600' }, { productoId: 'carre', kg: '5,5', precioKg: '7600' }]);
    expect(u).toHaveLength(1);
    expect(u[0].kg).toBe('15,5');
  });
});
