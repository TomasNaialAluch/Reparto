import { describe, expect, it } from 'vitest';
import { armarClave, armarCostos, cuentaDelPeriodo, periodoDe } from './ganancias';
import { armarVendedores } from './vendedores';

const claveDe = armarClave([{ id: 'car', nombre: 'Carré', alias: ['carre con hueso'] }, { id: 'bon', nombre: 'Bondiola' }]);
const compra = (ts, cortes) => ({ timestamp: ts, cortes });
const semanas = [
  { fechaInicio: '2026-12-14T12:00:00.000Z', mercaderia: [compra('2026-12-15T12:00:00.000Z', [{ corte: 'Carre con hueso', kg: 10, precioKg: 100 }, { corte: 'Carré', kg: 30, precioKg: 200 }])] },
  { fechaInicio: '2026-12-28T12:00:00.000Z', mercaderia: [compra('2026-12-29T12:00:00.000Z', [{ corte: 'Carré', kg: 5, precioKg: 300 }, { corte: 'Bondiola', kg: 5, precioKg: 0 }])],
    gastos: [{ monto: 50, fecha: '2026-12-30' }, { monto: 7, fecha: '2026-12-20' }], empleados: [{ sueldoSemanal: 20 }] },
];
const costoDe = armarCostos({ semanas, manuales: [{ id: 'bon', precios: [{ desde: '2026-12-29', precioKg: 90 }, { desde: '2026-12-01', precioKg: 80 }] }], claveDe });

describe('costo por corte', () => {
  it('promedia lo pagado en la semana y si no hubo compras usa la última', () => {
    expect(costoDe('car', '2026-12-19')).toBe(175);
    expect(costoDe('car', '2026-12-23')).toBe(175);
    expect(costoDe('car', '2026-12-28')).toBe(300);
  });
  it('sin compras con precio usa el cargado a mano para esa fecha; si no hay nada, no inventa', () => {
    expect(costoDe('bon', '2026-12-28')).toBe(80);
    expect(costoDe('bon', '2026-12-30')).toBe(90);
    expect(costoDe('car', '2026-12-01')).toBe(null);
    expect(costoDe(claveDe({ nombre: 'Otra cosa' }), '2026-12-30')).toBe(null);
  });
});

it('períodos: la semana va de lunes a domingo y el mes cruza el año', () => {
  expect(periodoDe('semana', '2027-01-03')).toMatchObject({ desde: '2026-12-28', hasta: '2027-01-04', texto: 'Del 28/12 al 3/1' });
  expect(periodoDe('semana', '2026-12-28', -1).desde).toBe('2026-12-21');
  expect(periodoDe('mes', '2027-01-31', -1)).toMatchObject({ desde: '2026-12-01', hasta: '2027-01-01', texto: 'Diciembre 2026' });
});

describe('cuenta de la semana', () => {
  const vendedores = armarVendedores([{ id: 'to', nombre: 'Tommy', ganancia: 'suya' }]);
  const fichas = { a: { id: 'a', nombre: 'A', vendedorId: 'trinidad' }, t: { id: 't', nombre: 'T', vendedorId: 'to' } };
  const b = (id, mas) => ({ id, fecha: '2026-12-30', clienteId: 'a', clienteNombre: 'A', renglones: [{ productoId: 'car', producto: 'Carré', kg: 2 }], total: 1000, ...mas });
  const r = cuentaDelPeriodo({
    periodo: periodoDe('semana', '2026-12-30'), vendedores, semanas, claveDe, costoDe, fichaDe: (x) => fichas[x.clienteId] || null,
    boletas: [
      b('1'), b('2', { canal: 'local', total: 700 }), b('3', { clienteId: 't', clienteNombre: 'T', total: 900 }),
      b('4', { clienteId: null, clienteNombre: 'Consumidor final', total: 650 }),
      b('5', { anulada: true }), b('6', { fecha: '2026-12-27' }), b('7', { renglones: [], total: 40 }),
      b('8', { renglones: [{ producto: 'Ribs', kg: 1 }], total: 60 }), b('9', { clienteId: 'b', vendedorId: 'to', total: 600 }),
    ],
    repartos: [{ id: 'r', date: '2026-12-31', clientes: [{ id: '1', clientName: 'X', billAmount: 500 }, { id: '2', clientName: 'Y', billAmount: 1000, boletaId: '1' }] }],
  });
  const fila = (id) => r.filas.find((f) => f.id === id);
  it('separa por vendedor y canal, y lo copiado en la boleta gana', () => {
    expect(fila('trinidad')).toMatchObject({ reparto: 400, local: 100, total: 500, ventas: 1700, kg: 4 });
    expect(fila('to')).toMatchObject({ reparto: 300, total: 300, aparte: true });
    expect(fila('sin')).toMatchObject({ local: 50, total: 50 });
  });
  it('lo de Tommy no suma en el negocio, y se ve lo que sacó al costo', () => {
    expect(r).toMatchObject({ casa: 550, total: 850, gastos: 50, sueldos: 20, queda: 480, sacado: [{ id: 'to', costo: 1200 }] });
  });
  it('lo que no se puede calcular queda aparte y dice qué falta', () => {
    expect(r.sinSumar.map((x) => [x.cliente, x.total, x.falta])).toEqual([['X', 500, 'kilos'], ['A', 60, 'costo'], ['A', 40, 'kilos']]);
    expect(r.faltaCosto).toEqual([{ clave: 'nombre-ribs', nombre: 'Ribs', boletas: 1 }]);
  });
});
