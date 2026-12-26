import { describe, expect, it } from 'vitest';
import { leerTextoBoleta } from './textoBoleta';

const productos = [{ id: 'p1', descripcion: 'Pechito', alias: [] }, { id: 'p2', descripcion: 'Carre', alias: [] }];

describe('pecho, pechito, manta y pechito de cerdo son el mismo producto', () => {
  it.each(['pecho', 'pechito', 'manta', 'pechito de cerdo', 'mantas'])('"%s" es Pechito', (nombre) => {
    expect(leerTextoBoleta(`4 kg ${nombre}`, productos)[0].productoId).toBe('p1');
  });
  it('si el producto cargado se llama Manta, "pechito" también lo encuentra', () => {
    expect(leerTextoBoleta('3 kg pechito', [{ id: 'm', descripcion: 'Manta', alias: [] }])[0].productoId).toBe('m');
  });
});

describe('un renglón sin unidad ("4 Manta", como se anota en Pedidos)', () => {
  it('reconoce el producto igual', () => {
    expect(leerTextoBoleta('4 Manta', productos)[0].productoId).toBe('p1');
    expect(leerTextoBoleta('4 Manta', [{ id: 'm', descripcion: 'Manta', alias: [] }])[0].productoId).toBe('m');
    expect(leerTextoBoleta('10 Carre', productos)[0].productoId).toBe('p2');
  });
});
