import { describe, it, expect } from 'vitest';
import { aCobrarDe, cobradoDe, faltaCobrar, estadoEntrega, estadoCobro, armarCobro, resumenReparto, aplicarCobrosALista, armarAnulacion, cobrosVigentes, filasEnConflicto, listaAlDia } from './entregas';

const ped = (extra = {}) => ({ id: 'p1', boletaTotal: 10000, ...extra });

describe('cobros', () => {
  it('suma lo cobrado, por medio y total', () => {
    const p = ped({ cobros: [{ monto: 4000, medio: 'efectivo' }, { monto: 1500.5, medio: 'transferencia' }] });
    expect(cobradoDe(p)).toBe(5500.5);
    expect(cobradoDe(p, 'efectivo')).toBe(4000);
    expect(faltaCobrar(p)).toBe(4499.5);
    expect(estadoCobro(p)).toBe('parcial');
  });
  it('sin boleta no hay nada que cobrar', () => {
    expect(aCobrarDe({})).toBe(0);
    expect(estadoCobro({})).toBe('sin-boleta');
  });
  it('queda cobrado cuando se llega al total', () => {
    expect(estadoCobro(ped({ cobros: [{ monto: 10000, medio: 'efectivo' }] }))).toBe('cobrado');
    expect(estadoCobro(ped())).toBe('sin-cobrar');
  });
  it('arma un cobro válido y rechaza los raros', () => {
    const c = armarCobro({ monto: '12.500,50', medio: 'efectivo', por: 'juan@x.com' });
    expect(c).toMatchObject({ monto: 12500.5, medio: 'efectivo', por: 'juan@x.com' });
    expect(() => armarCobro({ monto: '', medio: 'efectivo' })).toThrow();
    expect(() => armarCobro({ monto: '0', medio: 'efectivo' })).toThrow();
    expect(() => armarCobro({ monto: '100', medio: 'cheque' })).toThrow();
  });
});

describe('resumen del reparto', () => {
  it('cuenta entregas, efectivo a traer y deudas', () => {
    const lista = [
      ped({ id: 'a', entrega: { estado: 'entregado' }, cobros: [{ monto: 10000, medio: 'efectivo' }] }),
      ped({ id: 'b', entrega: { estado: 'entregado' }, cobros: [{ monto: 3000, medio: 'transferencia' }] }),
      ped({ id: 'c' }),
      ped({ id: 'd', entrega: { estado: 'no-entregado' } }),
    ];
    expect(estadoEntrega(lista[2])).toBe('por-entregar');
    expect(resumenReparto(lista)).toMatchObject({
      total: 4, entregados: 2, noEntregados: 1, porEntregar: 1, efectivo: 10000, transferencias: 3000, cobrado: 13000, falta: 7000, conDeuda: 1,
    });
  });
});

describe('pasar los cobros a la lista de Mi Reparto', () => {
  it('completa quién pagó y deja igual a los demás', () => {
    const clientes = [
      { id: 'x', pedidoId: 'p1', billAmount: 10000, paymentStatus: 'pending', paymentAmount: 0 },
      { id: 'y', pedidoId: 'p2', billAmount: 5000, paymentStatus: 'pending', paymentAmount: 0 },
      { id: 'z', billAmount: 1, paymentStatus: 'pending', paymentAmount: 0 },
    ];
    const pedidos = [ped({ id: 'p1', cobros: [{ monto: 4000, medio: 'efectivo', hora: '2026-12-30T15:00:00Z' }] }), ped({ id: 'p2', boletaTotal: 5000 })];
    const r = aplicarCobrosALista(clientes, pedidos);
    expect(r[0]).toMatchObject({ paymentAmount: 4000, paymentStatus: 'partial' });
    expect(r[0].pagos[0]).toMatchObject({ medio: 'efectivo', fecha: '2026-12-30', origen: 'chofer' });
    expect(r[1]).toBe(clientes[1]);
    expect(r[2]).toBe(clientes[2]);
  });
});

describe('errores y pagos cargados a mano', () => {
  const cobro = { id: 'c1', monto: 4000, medio: 'efectivo', hora: '2026-12-30T15:00:00Z' };
  const fila = { pedidoId: 'p1', billAmount: 10000, paymentStatus: 'pending', paymentAmount: 0 };
  it('anular deja el cobro en cero y conserva el rastro', () => {
    const p = ped({ cobros: [cobro, armarAnulacion(cobro, { por: 'x' })] });
    expect(cobradoDe(p)).toBe(0);
    expect(cobradoDe(p, 'efectivo')).toBe(0);
    expect(cobrosVigentes(p)).toEqual([]);
    expect(p.cobros).toHaveLength(2);
  });
  it('una vez pasado queda al día; si después se anula, vuelve a pendiente', () => {
    const p = ped({ cobros: [cobro] });
    const pasada = aplicarCobrosALista([fila], [p]);
    expect(listaAlDia([fila], [p])).toBe(false);
    expect(listaAlDia(pasada, [p])).toBe(true);
    const anulado = ped({ cobros: [cobro, armarAnulacion(cobro, {})] });
    expect(aplicarCobrosALista(pasada, [anulado])[0]).toMatchObject({ paymentAmount: 0, paymentStatus: 'pending', pagos: [] });
  });
  it('no pisa un pago que alguien cargó a mano, y avisa si no coincide', () => {
    const aMano = { ...fila, paymentAmount: 7000, paymentStatus: 'partial' };
    const p = ped({ cobros: [cobro] });
    expect(aplicarCobrosALista([aMano], [p])[0]).toBe(aMano);
    expect(filasEnConflicto([aMano], [p])).toHaveLength(1);
    expect(filasEnConflicto([fila], [p])).toHaveLength(0);
  });
});
