import { describe, expect, it } from 'vitest';
import { ANCHO_CARACTER, tamanoTotal, tamanoTotalCelular } from './letraTotal';

describe('tamaño del total', () => {
  it('un monto corto usa el tamaño base', () => {
    expect(tamanoTotal('$ 1.000,00', 31, 240)).toBe(31);
  });
  it('un monto largo se achica hasta entrar', () => {
    const texto = '$ 11.210.500,00';
    const tam = tamanoTotal(texto, 150, 740);
    expect(tam).toBeLessThan(150);
    expect(tam * ANCHO_CARACTER * texto.length).toBeLessThanOrEqual(740);
  });
  it('en el link depende del ancho del celular', () => {
    expect(tamanoTotalCelular('$ 11.210.500,00')).toContain('/ 8.55');
  });
});
