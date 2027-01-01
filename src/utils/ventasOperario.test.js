import { describe, expect, it } from 'vitest';
import { cambiosContraLoMandado, faltaRevisar, gruposDeCarga, huella, kgPedidos, kilosDe, ventasPorRevisar } from './ventasOperario';
import { filasDeBoleta } from './pedidoABoleta';

const r = (id, texto, kg = '') => ({ id, texto, kg });
describe('ventas del operario', () => {
  it('ordena las que faltan revisar y saca las que ya tienen boleta', () => {
    const v = (id, en, mas = {}) => ({ id, revision: { estado: 'pendiente', en }, ...mas });
    const lista = [v('b', '2027-01-01T10:00:00Z'), v('a', '2027-01-01T09:00:00Z'), v('c', '2027-01-01T08:00:00Z', { boletaId: 'x' }), { id: 'd' }, v('e', '', { revision: { estado: 'aprobada' } })];
    expect(ventasPorRevisar(lista).map((x) => x.id)).toEqual(['a', 'b']);
    expect(faltaRevisar({})).toBe(false);
  });
  it('suma kilos y lee los pedidos', () => {
    expect(kilosDe({ renglones: [r('a', 'x', '12,5'), r('b', 'y', '3.25'), r('c', 'z')] })).toBe(15.75);
    expect(kgPedidos('20 kg Bondiola')).toBe(20);
    expect(kgPedidos('7,5 kilos de carré')).toBe(7.5);
    expect(kgPedidos('2 M')).toBe(null);
  });
  it('agrupa los kilos por pedido y marca los que no coinciden con lo pedido', () => {
    const [g, ...otros] = gruposDeCarga([
      { id: 'p', cliente: 'Ana', renglones: [r('a', '20 kg Bondiola', '205'), r('b', '10 kg Pechito', '10'), r('c', 'Carré')], cargaOperario: { nombre: 'Juan', en: '2027-01-01T10:00:00Z', pesos: { a: { kg: '205' }, b: { kg: '10', antes: '9' }, borrado: { kg: '1' } } } },
      { id: 'sin', renglones: [] },
    ]);
    expect(otros).toEqual([]);
    expect(g.pesos.map((x) => [x.texto, x.kg, x.antes, x.raro])).toEqual([['20 kg Bondiola', '205', '', true], ['10 kg Pechito', '10', '9', false]]);
    expect(g.raros).toBe(1);
  });
  it('dice qué cambió de lo que mandó, aunque haya dos pesadas iguales', () => {
    const e = [{ texto: 'Bondiola', kg: '12,5' }, { texto: 'Bondiola', kg: '12,5' }, { texto: 'Carré', kg: '8' }];
    expect(cambiosContraLoMandado(e, [{ texto: 'Bondiola', kg: '12.5' }, { texto: 'Carré', kg: '9' }])).toEqual(['Bondiola: mandó 12,5 kg', 'Carré: mandó 8 kg']);
  });
  it('la huella cambia si cambian los kilos', () => {
    const p = { cliente: 'A', renglones: [r('a', 'x', '1')] };
    expect(huella(p)).toBe(huella({ ...p, vistoEn: 1 }));
    expect(huella(p)).not.toBe(huella({ ...p, renglones: [r('a', 'x', '2')] }));
  });
  it('un renglón con el nombre justo del producto se reconoce siempre', () => {
    const productos = [{ id: 'm', descripcion: '1/2 res' }, { id: 'b', descripcion: 'Bondiola' }];
    const { filas } = filasDeBoleta({ renglones: [r('1', '1/2 res', '80'), r('2', 'bondiola', '3')] }, productos, null);
    expect(filas.map((f) => [f.productoId, f.kg])).toEqual([['m', '80'], ['b', '3']]);
  });
});
