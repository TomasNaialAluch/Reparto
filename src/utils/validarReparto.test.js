import { describe, expect, it } from 'vitest';
import { estadoDePedido, filasParaValidar, resumenDeLote } from './validarReparto';

const productos = [{ id: 'p1', descripcion: 'Nalga' }, { id: 'p2', descripcion: 'Asado' }];
const ficha = { id: 'c1', nombre: 'Don Julio', preciosKg: { p1: { precioKg: 3800 } } };

describe('validar reparto', () => {
  it('arma una fila por renglón, también los sin kilos', () => {
    const pedido = { renglones: [{ id: 'a', texto: 'nalga', kg: '45' }, { id: 'b', texto: 'asado' }] };
    const filas = filasParaValidar(pedido, productos, ficha);
    expect(filas).toHaveLength(2);
    expect(filas[0].kg).toBe('45');
    expect(filas[1].kg).toBe('');
  });
  it('dice qué falta, en orden', () => {
    const f = (o) => ({ productoId: 'p1', kg: '5', precioKg: '10', afuera: false, ...o });
    expect(estadoDePedido(null, [f()]).clave).toBe('cliente');
    expect(estadoDePedido({}, [f({ productoId: null })]).clave).toBe('corte');
    expect(estadoDePedido({}, [f({ kg: '' })]).clave).toBe('kilos');
    expect(estadoDePedido({}, [f({ precioKg: '' })]).clave).toBe('precio');
    expect(estadoDePedido({}, [f(), f({ kg: '', afuera: true })]).clave).toBe('listo');
    expect(estadoDePedido({}, [f({ afuera: true })]).clave).toBe('kilos');
  });
  it('resume el lote', () => {
    expect(resumenDeLote([{ clave: 'listo' }, { clave: 'precio' }])).toMatchObject({ total: 2, listos: 1, todoListo: false });
    expect(resumenDeLote([{ clave: 'listo' }]).todoListo).toBe(true);
    expect(resumenDeLote([]).todoListo).toBe(false);
  });
});
