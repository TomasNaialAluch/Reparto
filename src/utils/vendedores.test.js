import { describe, expect, it } from 'vitest';
import { armarVendedores, canalHabitual, coincideVenta, contarPorVendedor, problemaNombre, selloDeVenta, ventaDe } from './vendedores';

const sol = { id: 'c1', nombre: 'Sol', roles: { cliente: true }, vendedorId: 'vt' };
const cf = { id: 'cf', nombre: 'Consumidor Final', roles: { cliente: true } };

describe('vendedores', () => {
  it('La Trinidad está siempre, y cada uno tiene su color', () => {
    const v = armarVendedores([{ id: 'vt', nombre: 'Tommy', ganancia: 'suya' }, { id: 'x', nombre: 'Ana', quitado: true }]);
    expect(v.map((x) => x.id)).toEqual(['trinidad', 'vt', 'x']);
    expect(new Set(v.map((x) => x.color)).size).toBe(3);
    expect(v[1]).toMatchObject({ mercaderia: 'trinidad', ganancia: 'suya' });
  });
  it('no deja repetir el nombre, pero sí el de uno que se quitó', () => {
    const v = armarVendedores([{ id: 'vt', nombre: 'Tommy' }, { id: 'x', nombre: 'Ana', quitado: true }]);
    expect(problemaNombre(' TOMMY ', v)).toMatch('Ya hay');
    expect(problemaNombre('la trinidad', v)).toMatch('Ya hay');
    expect(problemaNombre('Tommy', v, 'vt')).toBe('');
    expect(problemaNombre('Ana', v)).toBe('');
    expect(problemaNombre('  ', v)).toBeTruthy();
  });
  it('canal: el reparto manda, el consumidor final es local y el resto según su ficha', () => {
    expect(canalHabitual(cf)).toBe('local');
    expect(canalHabitual(sol)).toBe('reparto');
    expect(canalHabitual({ ...sol, canal: 'local' })).toBe('local');
    expect(selloDeVenta({ cliente: cf, enReparto: true }).canal).toBe('reparto');
    expect(selloDeVenta({ cliente: sol })).toEqual({ vendedorId: 'vt', canal: 'reparto' });
  });
  it('lo copiado en la boleta gana; las de antes usan la ficha de hoy', () => {
    expect(ventaDe({ vendedorId: 'trinidad', canal: 'local' }, sol)).toEqual({ vendedorId: 'trinidad', canal: 'local' });
    expect(ventaDe({ origen: 'facturacion' }, sol)).toEqual({ vendedorId: 'vt', canal: 'reparto' });
    expect(ventaDe({ origen: 'reparto', clienteNombre: 'X' }, null)).toEqual({ vendedorId: null, canal: 'reparto' });
    expect(ventaDe({ clienteNombre: 'Consumidor final' }, null).canal).toBe('local');
  });
  it('filtra y cuenta', () => {
    expect(coincideVenta({ vendedorId: null, canal: 'local' }, { vendedor: 'sin', canal: '' })).toBe(true);
    expect(coincideVenta({ vendedorId: 'vt', canal: 'local' }, { vendedor: 'vt', canal: 'reparto' })).toBe(false);
    expect(contarPorVendedor([sol, cf, { ...sol, activo: false }, { roles: { proveedor: true } }])).toEqual({ vt: 1, sin: 1 });
  });
});
