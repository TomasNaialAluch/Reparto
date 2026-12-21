import { describe, it, expect } from 'vitest';
import { leerTextoBoleta } from './textoBoleta';

const productos = ['Carre', 'Bondiola', 'Pechito', 'Jamon', 'Bondiola congelada', 'Churrasquito']
  .map((n, i) => ({ id: `p${i}`, descripcion: n, alias: n === 'Jamon' ? ['pernil'] : [] }));
const corto = (filas) => filas.map((f) => [f.productoId, f.kg, f.listo]);

describe('texto a boleta', () => {
  it('lee kilos y cortes en cualquier orden', () => {
    expect(corto(leerTextoBoleta('130 kg de carre, 12 kg de bondiola, pechito 30 kg', productos)))
      .toEqual([['p0', 130, true], ['p1', 12, true], ['p2', 30, true]]);
  });
  it('un número sin "kg" se toma como kilos pero queda para revisar', () => {
    const [f] = leerTextoBoleta('carre 12,5', productos);
    expect([f.productoId, f.kg, f.listo]).toEqual(['p0', 12.5, false]);
    expect(f.aviso).toMatch(/kilos/);
  });
  it('alias del bot: pernil es jamón', () => {
    expect(leerTextoBoleta('20 kg pernil', productos)[0].productoId).toBe('p3');
  });
  it('si hay dudas ofrece los candidatos', () => {
    const [f] = leerTextoBoleta('20kg bondi', productos);
    expect(f.productoId).toBeNull();
    expect(f.candidatos).toEqual(['p1', 'p4']);
    expect(f.listo).toBe(false);
  });
});
