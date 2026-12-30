import { describe, expect, it } from 'vitest';
import { boletaVencida, monitorAbierto, ordenBoleta, ordenPlanta, ordenPublicidad, ordenVigente } from './ordenPantalla';
import { armarHojas, armarVista, bloquesDe, cambiados, kgPedidos, resumenDe, textoFaltan } from './pantallaPlanta';

const HOY = '2026-12-30';
const r = (id, texto, kg = '', hecha = !!kg) => ({ id, texto, kg, hecha });
const pedido = (id, cliente, renglones, mas = {}) => ({ id, fecha: HOY, cliente, estado: 'pendiente', creada: `${HOY}T08:0${id.slice(1)}:00`, renglones, ...mas });
const PEDIDOS = [
  pedido('p1', 'Ana', [r('a', '20 kg Bondiola', '19,8'), r('b', '10 kg Pechito')], { repartoId: 'g1' }),
  pedido('p2', 'Beto', [r('c', '15 kg Matambre', '15')], { repartoId: 'g1' }),
  pedido('p3', 'Caro', [r('d', '3 medias reses'), r('e', '⚠ aviso')]),
  pedido('p4', 'Dani', [r('f', '1 kg asado', '1')], { estado: 'entregado' }),
  pedido('p5', 'Eva · 11 5555-0101 (web)', [r('g', '5 kg asado')], { origen: 'web' }),
  pedido('p6', 'Fede · 11 5555-0102 (web)', [r('h', '5 kg asado')], { origen: 'web', confirmadoEn: `${HOY}T09:00:00` }),
];
const REPARTOS = [{ id: 'g2', numero: 2, descripcion: 'Norte' }, { id: 'g1', numero: 1, descripcion: '' }];
const orden = (mas = {}) => ordenVigente(ordenPlanta({ fecha: HOY, ...mas }), HOY);

describe('orden del monitor', () => {
  it('sin orden, rota o de un día que pasó: publicidad, nunca pedidos', () => {
    [null, {}, { modo: 'x' }, { modo: 'planta', vista: 'pedidos' }, { modo: 'boleta' }, ordenPlanta({ fecha: '2026-12-29' })].forEach((o) => expect(ordenVigente(o, HOY).modo).toBe('publicidad'));
    expect(ordenVigente(ordenPlanta({ fecha: '2026-12-31' }), HOY).fecha).toBe('2026-12-31');
    expect(ordenVigente(ordenPublicidad(), HOY).id).toBeTruthy();
  });
  it('una boleta que llega tarde no se muestra, y sabe si el monitor está abierto', () => {
    const b = ordenBoleta({ filas: [] });
    expect([boletaVencida(b), boletaVencida(b, Date.now() + 6 * 60000)]).toEqual([false, true]);
    expect([monitorAbierto(null), monitorAbierto({ vistaEn: new Date() }), monitorAbierto({ vistaEn: new Date(Date.now() - 10 * 60000) })]).toEqual([false, true, false]);
  });
});

describe('pantalla de la planta', () => {
  it('muestra lo que falta primero, sin lo entregado, sin lo que nadie confirmó y sin teléfonos', () => {
    const v = armarVista(orden(), PEDIDOS, REPARTOS);
    expect(v.tarjetas.map((t) => t.cliente)).toEqual(['Ana', 'Caro', 'Fede', 'Beto']);
    expect(v.sinConfirmar).toBe(1);
    expect(JSON.stringify(v)).not.toMatch(/5555/);
    expect(v.resumen).toMatchObject({ pedidos: 4, completos: 1, faltan: 3, kgFaltan: 15, porPieza: 1, kg: 34.8 });
    expect(textoFaltan(v.resumen)).toBe('15 kg pedidos y 1 por pieza');
  });
  it('un reparto solo, un pedido solo y todos los repartos', () => {
    expect(armarVista(orden({ repartoId: 'g1' }), PEDIDOS, REPARTOS)).toMatchObject({ titulo: 'Reparto 1', tarjetas: [{ id: 'p1' }, { id: 'p2' }] });
    const uno = armarVista(orden({ pedidosIds: ['p4'] }), PEDIDOS, REPARTOS);
    expect([uno.titulo, uno.detalle, bloquesDe(uno, orden({ pedidosIds: ['p4'] }))[0].filas.length]).toEqual(['Dani', true, 1]);
    const o = orden({ vista: 'repartos' });
    const b = bloquesDe(armarVista(o, PEDIDOS, REPARTOS), o);
    expect(b.map((x) => [x.titulo, x.pie])).toEqual([['Reparto 1', '1 de 2 listos'], ['Reparto 2 · Norte', 'Todavía sin pedidos'], ['Sin reparto', '0 de 2 listos']]);
  });
  it('nada se pierde al repartir en hojas, tampoco un pedido más largo que la pantalla', () => {
    const muchos = Array.from({ length: 30 }, (_, i) => pedido(`p${i}`, `Cliente ${i}`, Array.from({ length: i === 4 ? 40 : 1 + (i % 6) }, (_x, k) => r(`${i}-${k}`, `${k + 1} kg corte con un nombre ${'largo '.repeat(k % 4)}`))));
    const o = orden();
    const hojas = armarHojas(bloquesDe(armarVista(o, muchos, []), o), { columnas: 3, altura: 12, porRenglon: 21 });
    const ids = hojas.flat(2).flatMap((b) => b.filas.map((f) => f.id));
    expect(ids.sort()).toEqual(muchos.flatMap((p) => p.renglones.map((x) => x.id)).sort());
    expect(hojas.every((h) => h.length <= 3 && h.every((c) => c.length))).toBe(true);
    expect(armarHojas([])).toEqual([[[]]]);
  });
  it('marca solo lo que cambió', () => {
    const otro = structuredClone(PEDIDOS);
    otro[0].renglones[1].kg = '9,7'; otro[1].updatedAt = 'x'; otro.push(pedido('p9', 'Nuevo', []));
    expect(cambiados(PEDIDOS, otro)).toEqual(['p1', 'p9']);
  });
  it('lee los kilos pedidos', () => {
    expect(['20 kg Bondiola', 'asado 10 kg', '3 medias reses', 'lo de siempre'].map(kgPedidos)).toEqual([20, 10, null, null]);
    expect(resumenDe([])).toMatchObject({ pedidos: 0, faltan: 0, kg: 0 });
  });
});
