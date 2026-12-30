import { describe, it, expect } from 'vitest';
import {
  preciosParaFicha, renglonesDeBoleta,
  agregarProducto, aplicarPreciosDeFicha, boletaDesdeTexto, calcular, faltaParaGuardar,
  quitarProducto, renglonesParaGuardar, sumarKilos,
} from './armadoBoleta';

const cliente = { id: 'c1', nombre: 'Caseros', precios: { carre: { precioKg: 7600 }, bondiola: { precioKg: 9000 } } };
const productos = [{ id: 'carre', descripcion: 'Carre' }, { id: 'bondiola', descripcion: 'Bondiola' }, { id: 'cabeza', descripcion: 'Cabeza' }];
const nombre = (id) => productos.find((p) => p.id === id)?.descripcion;

describe('armado de boleta', () => {
  it('agrega con el precio de la ficha y no repite', () => {
    let r = agregarProducto([], 'carre', cliente);
    r = agregarProducto(r, 'carre', cliente);
    r = agregarProducto(r, 'cabeza', cliente);
    expect(r).toEqual([
      { productoId: 'carre', kg: '', precioKg: '7600', deFicha: true },
      { productoId: 'cabeza', kg: '', precioKg: '', deFicha: false },
    ]);
    expect(quitarProducto(r, 'carre').map((x) => x.productoId)).toEqual(['cabeza']);
  });
  it('suma kilos si el producto ya estaba', () => {
    const r = sumarKilos([{ productoId: 'carre', kg: '10,5', precioKg: '7600', deFicha: true }], [{ productoId: 'carre', kg: 2 }, { productoId: 'bondiola', kg: 3 }], cliente);
    expect(r.map((x) => [x.productoId, x.kg])).toEqual([['carre', '12,5'], ['bondiola', '3']]);
  });
  it('calcula total y kilos, y dice qué falta', () => {
    const r = [{ productoId: 'carre', kg: '32,5', precioKg: '7600' }, { productoId: 'cabeza', kg: '6', precioKg: '' }];
    expect(calcular(r)).toMatchObject({ total: 247000, kg: 38.5 });
    expect(faltaParaGuardar(r, cliente, nombre)).toBe('Falta el precio de Cabeza. Escribilo para poder guardar.');
    expect(faltaParaGuardar([], null)).toBe('Primero elegí el cliente.');
    expect(faltaParaGuardar(r.slice(0, 1), cliente, nombre)).toBe('');
    expect(renglonesParaGuardar(r.slice(0, 1), nombre)).toEqual([{ producto: 'Carre', productoId: 'carre', kg: 32.5, precioKg: 7600 }]);
  });
  it('al cambiar de cliente toma los precios de su ficha', () => {
    const r = aplicarPreciosDeFicha([{ productoId: 'bondiola', kg: '1', precioKg: '1', deFicha: false }], cliente);
    expect(r[0]).toMatchObject({ precioKg: '9000', deFicha: true });
  });
  it('de un texto a una boleta (lo que podrá usar el bot)', () => {
    const { renglones, aRevisar } = boletaDesdeTexto('130 kg de carre, 12 kg de bondiola, 5 cajas de cabeza', productos, cliente);
    expect(calcular(renglones).total).toBe(130 * 7600 + 12 * 9000);
    expect(aRevisar.map((f) => f.productoId)).toEqual(['cabeza']);
  });
});

describe('renglonesDeBoleta', () => {
  it('vuelve a armar los renglones para editar', () => {
    const productos = [{ id: 'carre', descripcion: 'Carre' }, { id: 'bondiola', descripcion: 'Bondiola' }];
    const boleta = { renglones: [
      { producto: 'Carre', productoId: 'carre', kg: 150, precioKg: 7200 },
      { producto: 'bondiola', kg: 15.5, precioKg: 8700 },
      { producto: 'Pechito raro', kg: 3, precioKg: 100 },
    ] };
    const { renglones, perdidos } = renglonesDeBoleta(boleta, productos);
    expect(renglones).toEqual([
      { productoId: 'carre', kg: '150', precioKg: '7200', deFicha: false },
      { productoId: 'bondiola', kg: '15,5', precioKg: '8700', deFicha: false },
    ]);
    expect(perdidos).toEqual(['Pechito raro']);
  });
});

describe('preciosParaFicha', () => {
  const cliente = { nombre: 'Ana', precios: { a: { precioKg: 100 }, b: { precioKg: 200 } } };
  const r = (productoId, precioKg) => ({ productoId, kg: '1', precioKg });
  it('separa los que faltan de los que cambian, y saltea los iguales o vacíos', () => {
    expect(preciosParaFicha([r('a', '100'), r('b', '250,5'), r('c', '1.300'), r('d', '')], cliente)).toEqual({
      nuevos: [{ productoId: 'c', precioKg: 1300 }], distintos: [{ productoId: 'b', precioKg: 250.5, antes: 200 }],
    });
  });
  it('no ofrece nada si no hay ficha', () => {
    expect(preciosParaFicha([r('c', '10')], null)).toEqual({ nuevos: [], distintos: [] });
    expect(preciosParaFicha([r('c', '10')], { virtual: true })).toEqual({ nuevos: [], distintos: [] });
  });
});
