import { describe, expect, it } from 'vitest';
import { aplicarAjustes, ajustesDeBoleta } from './ajustesBoleta';
import { itemsImpresos, itemsParaFactura, nuevaBoleta } from './boletasVenta';
import { datosComprobante } from './comprobanteNoFiscal';

const aj = (tipo, valor, modo = 'pesos') => ({ id: tipo, tipo, motivo: '', modo, valor });
const renglones = [{ productoId: 'p', producto: 'Carne', kg: 10, precioKg: 1000 }];

describe('ajustes de boleta', () => {
  it('descuento en % y redondeo al múltiplo', () => {
    const r = aplicarAjustes(10000, [aj('descuento', '3', 'porcentaje')], { modo: 'multiplo', valor: '1000' });
    expect(r.total).toBe(10000); // 9700 → 10000
    expect(r.items.at(-1)).toMatchObject({ tipo: 'redondeo', monto: 300 });
  });
  it('el redondeo al múltiplo va siempre para arriba, y un total justo queda igual', () => {
    const redondear = (total, valor) => aplicarAjustes(total, [], { modo: 'multiplo', valor });
    expect(redondear(46400, '1000').total).toBe(47000);
    expect(redondear(46000.01, '1000').total).toBe(47000);
    expect(redondear(46000, '1000')).toMatchObject({ total: 46000, items: [] });
    expect(redondear(46410, '500').total).toBe(46500);
    expect(redondear(0.3, '0,1')).toMatchObject({ total: 0.3, items: [] });
    expect(redondear(0, '1000').items).toEqual([]);
  });
  it('redondear no tapa el aviso de que el descuento supera la venta', () => {
    expect(aplicarAjustes(1000, [aj('descuento', '1400')], { modo: 'multiplo', valor: '1000' }).problema).not.toBe('');
  });
  it('dejar el total en un valor', () => {
    expect(aplicarAjustes(10432, [], { modo: 'total', valor: '10000' }).total).toBe(10000);
  });
  it('los saldos no tocan el total de la venta, solo lo que paga', () => {
    const r = aplicarAjustes(10000, [aj('saldo', '2000'), aj('saldoAnterior', '500')]);
    expect(r.total).toBe(10000);
    expect(r.aPagar).toBe(8500);
  });
  it('la boleta guarda total de venta y aPagar; la factura no lleva los saldos y se pueden excluir los de precio', () => {
    const r = aplicarAjustes(10000, [aj('descuento', '1000'), aj('saldo', '2000')]);
    const b = { id: 'b1', ...nuevaBoleta({ cliente: { id: 'c', nombre: 'X' }, fecha: '2026-12-26', renglones, ajustes: r.items }) };
    expect(b.total).toBe(9000);
    expect(b.aPagar).toBe(7000);
    expect(itemsParaFactura([b]).map((i) => i.descripcion)).toEqual(['Carne', 'Descuento']);
    expect(itemsParaFactura([b], ['b1:0']).map((i) => i.descripcion)).toEqual(['Carne']);
    expect(datosComprobante(b).total).toBe(7000);
    expect(ajustesDeBoleta(b).ajustes).toHaveLength(2);
  });
  it('si los saldos cubren toda la venta, el total a pagar es 0 y no vuelve al total de la venta', () => {
    const r = aplicarAjustes(531890, [aj('saldo', '51600'), aj('saldo', '430290'), aj('saldo', '50000')]);
    expect(r.aPagar).toBe(0);
    expect(r.problema).toBe('');
    const b = nuevaBoleta({ cliente: { id: 'c', nombre: 'X' }, fecha: '2026-12-26', renglones: [{ productoId: 'p', producto: 'Carne', kg: 1, precioKg: 531890 }], ajustes: r.items });
    expect(b.aPagar).toBe(0);
    expect(datosComprobante(b).total).toBe(0);
  });
  it('avisa si el descuento supera la venta', () => {
    expect(aplicarAjustes(1000, [aj('descuento', '2000')]).problema).not.toBe('');
  });
  it('la factura de una boleta redondeada guarda el redondeo, pero no lo imprime', () => {
    const r = aplicarAjustes(46400, [], { modo: 'multiplo', valor: '1000' });
    const items = itemsParaFactura([{ id: 'b', renglones, ajustes: r.items }]);
    expect(items.map((i) => i.descripcion)).toEqual(['Carne', 'Redondeo']);
    expect(itemsImpresos(items).map((i) => i.descripcion)).toEqual(['Carne']);
  });
});
