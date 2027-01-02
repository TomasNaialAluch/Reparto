import { describe, expect, it } from 'vitest';
import { armarLista, boletasEnSemanaAbierta, conCorrecciones, deudaInicialAbierta, planDeArranque, totales } from './arranque';
import { cuentaDesde, diaDe } from './corteSaldos';
import { calcularDeudores } from './deudores';
import { calcularCuenta } from './cuentaContacto';
import { aTexto, deTexto, iguales } from './copiaDatos';
import { normalizarNombre } from './nombres';

// Todo inventado.
const D = '2027-01-04';
const ficha = (id, nombre, proveedor = false, mas = {}) => ({ id, nombre, nombreNormalizado: normalizarNombre(nombre), activo: true, roles: { proveedor, cliente: !proveedor }, ...mas });
const entrada = (id, proveedorId, proveedor, kg, precioKg, timestamp) => ({ id, proveedorId, proveedor, cortes: [{ corte: 'Carré', kg, precioKg }], timestamp });
const base = () => ({
  contactos: [ficha('a', 'Almacén Uno', false, { alias: ['Alma Uno'] }), ficha('p', 'Frigo Dos', true), ficha('x', 'Viejo Duplicado', false, { activo: false, fusionadoEn: 'a' })],
  personas: [{ id: 'pa', nombre: 'alma uno' }, { id: 'pz', nombre: 'Zulma' }],
  movimientos: [{ personaId: 'pa', tipo: 'suma', monto: 1000, fecha: '2026-12-20' }, { personaId: 'pa', tipo: 'resta', monto: 300, fecha: '2026-12-28' },
    { personaId: 'pa', tipo: 'suma', monto: 99, fecha: D }, { personaId: 'pz', tipo: 'resta', monto: 50, fecha: '2026-09-01' }],
  repartos: [{ date: '2026-12-30', clientes: [{ clientName: 'Almacén Uno', billAmount: 500, paymentAmount: 200 }, { clientName: 'Pagó Todo', billAmount: 10, paymentAmount: 10 }] },
    { date: '2027-01-05', clientes: [{ clientName: 'Almacén Uno', billAmount: 77, paymentAmount: 0 }] }],
  saldos: [{ id: 's0', clientName: 'Frigo Dos', contactoId: 'p', date: '2026-12-01', finalBalance: -9999 },
    { id: 's1', clientName: 'Frigo Dos', contactoId: 'p', date: '2026-12-28', finalBalance: -400, boletas: [{ mercaderiaEntradaId: 'e1' }] }],
  semanas: [{ id: 'w1', fechaInicio: '2026-12-28T12:00:00Z', cerrada: false, pagosProveedoresEstado: { boletasPagadas: { 'boleta-e3': true } },
    mercaderia: [entrada('e1', 'p', 'Frigo Dos', 10, 100, '2026-12-28T12:00:00Z'), entrada('e2', 'p', 'Frigo Dos', 2, 100, '2026-12-29T12:00:00Z'), entrada('e3', 'p', 'Frigo Dos', 5, 100, '2026-12-29T12:00:00Z')] },
  { id: 'w0', fechaInicio: '2026-11-02T12:00:00Z', fechaCierre: '2026-11-07T12:00:00Z', cerrada: true, mercaderia: [entrada('e0', 'p', 'Frigo Dos', 7, 100, '2026-11-02T12:00:00Z')] }],
  vinculaciones: [],
});
const deudores = (b, desde) => calcularDeudores({ ...b, desde }, (n) => b.contactos.find((c) => [c.nombre, ...(c.alias || [])].some((x) => normalizarNombre(x) === normalizarNombre(n))) || null);

describe('lista de saldos iniciales', () => {
  const filas = armarLista(base(), D);
  const de = (n) => filas.find((f) => f.nombre === n);
  it('junta los lugares de una misma persona, también por otro nombre, y solo lo anterior', () => {
    expect(de('Almacén Uno').partes).toEqual({ deudas: 700, saldo: 0, reparto: 300, compras: 0 });
    expect(de('Almacén Uno').sistema).toBe(1000);
    expect(de('Almacén Uno').avisos.map((a) => a.tipo)).toContain('varios');
    expect(de('Pagó Todo')).toBeUndefined();
  });
  it('del proveedor toma el último saldo y las boletas sin pagar que no estaban adentro', () => {
    const p = de('Frigo Dos');
    expect(p.partes).toEqual({ deudas: 0, saldo: -400, reparto: 0, compras: -200 });
    expect(p.destino).toBe('saldos');
    expect(p.avisos.find((a) => a.tipo === 'sinMarcar').monto).toBe(700);
  });
  it('avisa nombres parecidos, pero no los que cambian de número', () => {
    const b = base(); b.personas = ['Rosario', 'Rosarió', 'Rosarioo', 'Local 12', 'Local 14'].map((nombre, i) => ({ id: `q${i}`, nombre }));
    b.movimientos = b.personas.map((p) => ({ personaId: p.id, tipo: 'suma', monto: 5, fecha: '2027-01-01' }));
    const con = armarLista(b, D).filter((f) => f.avisos.some((a) => a.tipo === 'parecido')).map((f) => f.nombre);
    expect(con).toEqual(['Rosario', 'Rosarioo']);
  });
  it('marca lo dudoso', () => {
    expect(de('Zulma').avisos.map((a) => a.tipo)).toEqual(['sinContacto', 'viejo']);
  });
  it('las boletas de una semana recién cerrada no se pierden', () => {
    const b = base(); b.semanas[0] = { ...b.semanas[0], cerrada: true, fechaCierre: '2027-01-02T20:00:00Z' };
    b.semanas.push({ id: 'w2', fechaInicio: '2027-01-02T21:00:00Z', cerrada: false, mercaderia: [] });
    expect(armarLista(b, D).find((f) => f.nombre === 'Frigo Dos').partes.compras).toBe(-200);
    expect(boletasEnSemanaAbierta(b.semanas, D)).toBe(0);
    expect(boletasEnSemanaAbierta(base().semanas, D)).toBe(2);
  });
  it('lo corregido manda, y si el sistema cambia hay que volver a mirarlo', () => {
    const c = conCorrecciones(filas, { 'c:a': { monto: 800, visto: 1000, listo: true }, 'c:p': { listo: true, visto: -1 } }, [{ clave: 'n:nuevo', nombre: 'Nuevo' }]);
    expect(c.find((f) => f.clave === 'c:a')).toMatchObject({ monto: 800, listo: true });
    expect(c.find((f) => f.clave === 'c:p').listo).toBe(false);
    expect(c.find((f) => f.clave === 'c:p').avisos[0].tipo).toBe('cambio');
    expect(c.find((f) => f.clave === 'n:nuevo').monto).toBe(0);
    expect(totales(c)).toMatchObject({ nosDeben: 800, debemos: 650, listos: 1 });
  });
});

describe('arrancar', () => {
  /** Aplica el plan sobre los datos en memoria, como hace la base. */
  const aplicar = (b, correcciones = {}) => {
    const filas = conCorrecciones(armarLista(b, D), correcciones);
    let n = 0;
    planDeArranque(filas, D).forEach(({ coleccion, datos, movimiento }) => {
      n += 1; const id = `n${n}`;
      if (coleccion === 'deudaMovimientos') b.movimientos.push({ id, ...datos });
      if (coleccion === 'clientBalances') b.saldos.push({ id, ...datos });
      if (coleccion === 'deudaPersonas') { b.personas.push({ id, ...datos }); b.movimientos.push({ ...movimiento, personaId: id }); }
    });
    return b;
  };
  const cuentaDe = (b, id) => b.movimientos.filter((m) => m.personaId === id).reduce((t, m) => t + (m.tipo === 'suma' ? 1 : -1) * m.monto, 0);

  it('cada uno debe lo que se puso, más lo que pasó desde ese día, y nada de antes', () => {
    const b = aplicar(base(), { 'c:a': { monto: 850 } });
    expect(cuentaDe(b, 'pa')).toBe(850 + 99);
    expect(deudores(b, D)).toMatchObject([{ nombre: 'Almacén Uno', total: 850 + 99 + 77 }]);
  });
  it('en cero: no queda nada anterior', () => {
    const b = aplicar(base(), { 'c:a': { monto: 0 }, 'c:p': { monto: 0 }, 'n:zulma': { monto: 0 } });
    expect(cuentaDe(b, 'pz')).toBe(0);
    expect(deudores(b, D)[0].total).toBe(99 + 77);
    expect(b.saldos).toHaveLength(2);
  });
  it('lo que le debemos a un proveedor queda en un saldo que el próximo saldo reemplaza', () => {
    const b = aplicar(base());
    const s = b.saldos.at(-1);
    expect(s).toMatchObject({ finalBalance: -600, totalDeuda: 600, date: D, saldoInicial: true });
    expect(deudaInicialAbierta(b.contactos[1], b.saldos, D)).toBe(600);
    b.saldos.push({ contactoId: 'p', date: '2027-01-08', finalBalance: -100 });
    expect(deudaInicialAbierta(b.contactos[1], b.saldos, D)).toBe(0);
  });
  it('sin fecha de arranque, los cálculos dan lo mismo de siempre', () => {
    const b = base();
    expect(calcularCuenta(b.contactos[1], b.semanas, []).totales).toMatchObject({ pendiente: 1200, sinMarcar: 700 });
    expect(calcularCuenta(b.contactos[1], b.semanas, [], D).totales).toMatchObject({ pendiente: 0, sinMarcar: 0, comprado: 2400 });
    expect(deudores(b, null)[0].total).toBe(700 + 99 + 300 + 77);
  });
});

describe('fechas y copia', () => {
  it('usa el día de Argentina', () => {
    expect(diaDe('2027-01-04T01:30:00.000Z')).toBe('2027-01-03');
    expect(cuentaDesde('2027-01-04', D)).toBe(true);
    expect(cuentaDesde(undefined, D)).toBe(false);
    expect(cuentaDesde(undefined, null)).toBe(true);
  });
  it('la copia vuelve igual', () => {
    const fecha = { seconds: 5, nanoseconds: 7, toDate: () => new Date(5000) };
    const original = { a: [1, null, { f: fecha }], l: { latitude: 1, longitude: 2 }, t: 'x' };
    const texto = JSON.parse(JSON.stringify(aTexto(original)));
    const vuelta = deTexto(texto, { fecha: (seconds, nanoseconds) => ({ seconds, nanoseconds, toDate() {} }), lugar: (latitude, longitude) => ({ latitude, longitude }) });
    expect(iguales(aTexto(vuelta), texto)).toBe(true);
    expect(vuelta.a[2].f.seconds).toBe(5);
  });
});
