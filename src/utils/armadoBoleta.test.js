import { describe, it, expect } from 'vitest';
import {
  preciosParaFicha, renglonesDeBoleta,
  agregarLibre, agregarProducto, aplicarPreciosDeFicha, boletaDesdeTexto, calcular, faltaParaGuardar,
  cambiarRenglon, quitarRenglon, renglonesParaGuardar, repetirRenglon, sumarKilos,
} from './armadoBoleta';

const cliente = { id: 'c1', nombre: 'Caseros', precios: { carre: { precioKg: 7600 }, bondiola: { precioKg: 9000 } } };
const productos = [{ id: 'carre', descripcion: 'Carre' }, { id: 'bondiola', descripcion: 'Bondiola' }, { id: 'cabeza', descripcion: 'Cabeza' }];
const nombre = (id) => productos.find((p) => p.id === id)?.descripcion;

describe('armado de boleta', () => {
  it('agrega con el precio de la ficha', () => {
    let r = agregarProducto([], 'carre', cliente);
    r = agregarProducto(r, 'cabeza', cliente);
    expect(r).toEqual([
      { productoId: 'carre', kg: '', precioKg: '7600', deFicha: true },
      { productoId: 'cabeza', kg: '', precioKg: '', deFicha: false },
    ]);
    expect(quitarRenglon(r, 0).map((x) => x.productoId)).toEqual(['cabeza']);
  });
  it('el mismo producto puede ir dos veces, y cada renglón se cambia y se quita solo', () => {
    let r = [{ productoId: 'carre', kg: '10', precioKg: '7000', deFicha: false }];
    r = agregarProducto(r, 'carre', cliente);
    expect(r[1]).toEqual({ productoId: 'carre', kg: '', precioKg: '7000', deFicha: false }); // con el precio de esta boleta
    expect(faltaParaGuardar(r, cliente, nombre)).toBe('Faltan los kilos de Carre (2 de 2).');
    r = cambiarRenglon(r, 1, { kg: '5,5' });
    expect(renglonesParaGuardar(r, nombre)).toEqual([
      { producto: 'Carre', productoId: 'carre', kg: 10, precioKg: 7000 }, { producto: 'Carre', productoId: 'carre', kg: 5.5, precioKg: 7000 },
    ]);
    expect(calcular(r)).toMatchObject({ total: 108500, kg: 15.5 });
    expect(quitarRenglon(r, 0).map((x) => x.kg)).toEqual(['5,5']);
  });
  it('otra pesada queda justo debajo, sin kilos', () => {
    const r = repetirRenglon([{ productoId: 'carre', kg: '10', precioKg: '7000' }, { productoId: 'cabeza', kg: '3', precioKg: '1' }], 0);
    expect(r.map((x) => [x.productoId, x.kg, x.precioKg])).toEqual([['carre', '10', '7000'], ['carre', '', '7000'], ['cabeza', '3', '1']]);
  });
  it('lo leído del texto va cada pesada en su renglón, y completa el que estaba sin kilos', () => {
    const r = sumarKilos([{ productoId: 'carre', kg: '10,5', precioKg: '7600', deFicha: true }, { productoId: 'bondiola', kg: '', precioKg: '9000', deFicha: true }],
      [{ productoId: 'carre', kg: 2 }, { productoId: 'bondiola', kg: 3 }, { productoId: 'bondiola', kg: 4 }], cliente);
    expect(r.map((x) => [x.productoId, x.kg])).toEqual([['carre', '10,5'], ['bondiola', '3'], ['carre', '2'], ['bondiola', '4']]);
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
  it('un corte que no está en la lista va con el nombre escrito, y no toca la ficha', () => {
    let r = agregarLibre([], ' Pecho de ternera ');
    expect(faltaParaGuardar(r, cliente, nombre)).toBe('Faltan los kilos de Pecho de ternera.');
    r = cambiarRenglon(r, 0, { kg: '4', precioKg: '5000' });
    r = sumarKilos(r, [{ productoId: null, nombre: 'pecho de ternera', kg: 2 }], cliente); // repetido: con el precio de esta boleta
    expect(renglonesParaGuardar(aplicarPreciosDeFicha(r, cliente), nombre)).toEqual([
      { producto: 'Pecho de ternera', productoId: null, kg: 4, precioKg: 5000 }, { producto: 'pecho de ternera', productoId: null, kg: 2, precioKg: 5000 },
    ]);
    expect(calcular(r).total).toBe(30000);
    expect(preciosParaFicha(r, cliente)).toEqual({ nuevos: [], distintos: [], varios: [] });
    expect(faltaParaGuardar(cambiarRenglon(r, 0, { nombre: ' ' }), cliente, nombre)).toBe('Hay un corte sin nombre. Escribilo para poder guardar.');
  });
  it('a una de dos pesadas se le cambia el nombre, y al editar la boleta lo conserva', () => {
    let r = agregarProducto(agregarProducto([], 'carre', cliente), 'carre', cliente).map((x) => ({ ...x, kg: '1' }));
    r = cambiarRenglon(r, 1, { nombre: 'Carre fresco' });
    const guardados = renglonesParaGuardar(r, nombre);
    expect(guardados.map((x) => [x.producto, x.productoId])).toEqual([['Carre', 'carre'], ['Carre fresco', 'carre']]);
    expect(renglonesDeBoleta({ renglones: guardados }, productos).map((x) => x.nombre)).toEqual([undefined, 'Carre fresco']);
    expect(renglonesParaGuardar(cambiarRenglon(r, 1, { nombre: '' }), nombre)[1].producto).toBe('Carre'); // borrado: vuelve al de la lista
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
    expect(renglonesDeBoleta(boleta, productos)).toEqual([
      { productoId: 'carre', kg: '150', precioKg: '7200', deFicha: false },
      { productoId: 'bondiola', kg: '15,5', precioKg: '8700', deFicha: false },
      { productoId: null, nombre: 'Pechito raro', kg: '3', precioKg: '100', deFicha: false },
    ]);
  });
});

describe('preciosParaFicha', () => {
  const cliente = { nombre: 'Ana', precios: { a: { precioKg: 100 }, b: { precioKg: 200 } } };
  const r = (productoId, precioKg) => ({ productoId, kg: '1', precioKg });
  it('separa los que faltan de los que cambian, y saltea los iguales o vacíos', () => {
    expect(preciosParaFicha([r('a', '100'), r('b', '250,5'), r('c', '1.300'), r('d', '')], cliente)).toEqual({
      nuevos: [{ productoId: 'c', precioKg: 1300 }], distintos: [{ productoId: 'b', precioKg: 250.5, antes: 200 }], varios: [],
    });
  });
  it('un corte repetido se ofrece una vez; con dos precios no se elige ninguno', () => {
    expect(preciosParaFicha([r('c', '1300'), r('c', '1300'), r('a', '100'), r('a', '90')], cliente)).toEqual({
      nuevos: [{ productoId: 'c', precioKg: 1300 }], distintos: [], varios: [{ productoId: 'a', precios: [100, 90], antes: 100 }],
    });
  });
  it('no ofrece nada si no hay ficha', () => {
    expect(preciosParaFicha([r('c', '10')], null)).toEqual({ nuevos: [], distintos: [], varios: [] });
    expect(preciosParaFicha([r('c', '10')], { virtual: true })).toEqual({ nuevos: [], distintos: [], varios: [] });
  });
});
