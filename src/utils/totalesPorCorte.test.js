import { describe, expect, it } from 'vitest';
import { normalizarNombre } from './nombres';
import { textoCantidades, textoParaPlanta, totalesPorCorte } from './totalesPorCorte';

const catalogo = ['Carré', 'Pechito', 'Churrasquito', 'Bondiola'].map((nombre, i) => ({
  id: `c${i}`, nombre, nombreNormalizado: normalizarNombre(nombre), alias: [],
}));
const pedidos = [
  { id: 'a', estado: 'pendiente', renglones: [{ texto: '8 Carré' }, { texto: '6 Pechito' }] },
  { id: 'b', estado: 'armado', renglones: [{ texto: '4 carre' }, { texto: '5 kg churrasquito' }] },
  { id: 'c', estado: 'entregado', renglones: [{ texto: '100 Carré' }] },
  { id: 'd', estado: 'pendiente', renglones: [{ texto: '⚠ Pide envío' }, { texto: 'algo raro' }] },
];

describe('totales por corte', () => {
  it('suma por corte y unidad, sin contar lo entregado ni las notas del bot', () => {
    const { cortes, sinReconocer } = totalesPorCorte(pedidos, catalogo);
    const carre = cortes.find((c) => c.corte === 'Carré');
    expect(carre.cantidades).toEqual({ u: 12 });
    expect(carre.pedidos).toEqual(['a', 'b']);
    expect(cortes[0].corte).toBe('Carré');
    expect(cortes.find((c) => c.corte === 'Churrasquito').cantidades).toEqual({ kg: 5 });
    expect(sinReconocer).toEqual([{ pedidoId: 'd', texto: 'algo raro' }]);
  });

  it('puede incluir lo entregado', () => {
    const { cortes } = totalesPorCorte(pedidos, catalogo, { incluirEntregados: true });
    expect(cortes.find((c) => c.corte === 'Carré').cantidades).toEqual({ u: 112 });
  });

  it('arma textos legibles', () => {
    expect(textoCantidades({ u: 34, kg: 4.5, gancho: 1 })).toBe('34 u · 4,5 kg · 1 gancho');
    const texto = textoParaPlanta('22/12', totalesPorCorte(pedidos, catalogo));
    expect(texto).toContain('Carré: 12 u (2 pedidos)');
    expect(texto).toContain('- algo raro');
  });
});
