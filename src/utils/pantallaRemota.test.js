import { describe, expect, it } from 'vitest';
import { aplicarRemotos, DIAPOSITIVAS_PUBLICIDAD, PARTES_PUBLICIDAD } from './pantallaRemota';
import { AJUSTES_INICIALES, DIAPOSITIVAS, normalizarAjustes } from './pantallaNegocio';
import { PARTES } from './presentacion';
import { buscarAccion } from './arbolApp';

describe('ajustes del monitor desde otro lado', () => {
  it('conoce las mismas partes que el panel', () => {
    expect(PARTES_PUBLICIDAD).toEqual(PARTES.map((p) => p.id));
    expect(DIAPOSITIVAS_PUBLICIDAD).toEqual(DIAPOSITIVAS.map((d) => d.id));
    expect(buscarAccion('pantalla_parte').campos[0].opciones).toEqual([...DIAPOSITIVAS_PUBLICIDAD, ...PARTES_PUBLICIDAD]);
  });
  it('aplica solo lo nuevo, y lo cambiado a mano después queda', () => {
    const r = aplicarRemotos(AJUSTES_INICIALES, { volumen: { valor: 0.3, en: 10 }, parte_clima: { valor: false, en: 12 }, parte_precios: { valor: true, en: 13 }, precios: { valor: [{ nombre: 'Nalga', precio: 9000 }], en: 13 } });
    expect(r.hasta).toBe(13);
    expect(normalizarAjustes(r.ajustes)).toMatchObject({ volumen: 0.3, partes: { clima: false }, precios: [{ nombre: 'Nalga', precio: 9000 }] });
    expect(r.ajustes.activas).toContain('precios');
    const otra = aplicarRemotos({ ...r.ajustes, volumen: 0.9 }, { volumen: { valor: 0.3, en: 10 }, cadaMin: { valor: 30, en: 20 } }, r.hasta);
    expect(otra.ajustes).toMatchObject({ volumen: 0.9, cadaMin: 30 });
    expect(aplicarRemotos(AJUSTES_INICIALES, { volumen: { valor: 1, en: 5 } }, 20).ajustes).toBeNull();
  });
});
