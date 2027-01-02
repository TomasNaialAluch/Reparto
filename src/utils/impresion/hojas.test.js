import { describe, expect, it } from 'vitest';
import { HOJAS, htmlHoja } from './hojas';

const semana = {
  fechaInicio: '2027-01-04', mercaderia: [{ dia: 'Lunes', proveedor: 'Uno', cortes: [{ corte: 'Nalga', kg: 10, precioKg: 80 }] }], embutidos: [{ dia: 'Lunes', embutidos: [{ tipo: 'Chorizo', kg: 4, precioKg: 40 }] }],
  empleados: [{ nombre: 'Beto', sueldoSemanal: 600 }], adelantos: [{ empleado: 'Beto', monto: 100 }], gastos: [{ dia: 'Lunes', descripcion: 'Nafta', monto: 50 }], clientesCuenta: [], pagosProveedores: [],
};
const html = (id, ...d) => htmlHoja(HOJAS[id](...d)).replace(/\s/g, ' ');

describe('hojas para imprimir', () => {
  it('la lista del reparto suma y dice quién debe', () => {
    const h = html('mi_reparto_imprimir', { nombre: 'Norte', date: '2027-01-04', clientes: [{ clientName: 'Sol <b>', billAmount: 1000, paymentStatus: 'paid' }, { clientName: 'Luna', billAmount: 2000, paymentStatus: 'pending' }] });
    expect(h).toContain('04/01/2027'); expect(h).toContain('3.000'); expect(h).toContain('Debe'); expect(h).not.toContain('Sol <b>');
  });
  it('el saldo muestra cada movimiento, con el número del cheque', () => {
    const h = html('saldo_imprimir', { clientName: 'Uno', date: '2027-01-04', boletas: [{ amount: '1.500,50' }], cheques: [{ id: '123', amount: '500' }], finalBalance: -1000.5 });
    expect(h).toContain('1.500,5'); expect(h).toContain('Cheque 123'); expect(h).toContain('Saldo que se debe');
  });
  it('la semana y el balance cierran', () => {
    expect(html('semana_imprimir', semana)).toMatch(/Nalga.*800.*Beto.*600.*100.*500/);
    const b = HOJAS.balance_imprimir(semana, { ganancia: { mercaderia: 100, embutidos: 50 } });
    expect(b.pie[0][1]).toMatch(/550/); // 10×100 + 4×50 - 50 - 600
  });
  it('la factura lleva tipo, número y total', () => {
    const h = html('factura_imprimir', { tipo: 'Factura C', numero: 7, clienteNombre: 'Sol', fecha: '2027-01-04', items: [{ cantidad: 1, descripcion: 'Nalga', precioUnit: 1000, prTotal: 1000 }], subtotal: 1000, total: 1000, ivaPct: 0 });
    expect(h).toContain('0001-00000007'); expect(h).toContain('Nalga');
  });
  it('sin datos lo dice', () => expect(html('tabla_imprimir', { nombre: 'X', columnas: ['A'], filas: [] })).toContain('No hay nada cargado'));
});
