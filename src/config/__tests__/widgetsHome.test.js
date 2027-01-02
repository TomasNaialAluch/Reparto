import { describe, it, expect } from 'vitest';
import { ladoDe, normalizarWidgets, ponerWidget, subirWidget } from '../widgetsHome';

const fabrica = { izquierda: ['noticias'], derecha: ['clima'], ocultos: [] };

describe('widgets del Inicio', () => {
  it('sin nada guardado: noticias a la izquierda y clima a la derecha', () => {
    expect(normalizarWidgets(undefined)).toEqual(fabrica);
    expect(normalizarWidgets({ izquierda: 'x' })).toEqual(fabrica);
  });
  it('respeta lo guardado, saca repetidos y desconocidos, y suma los nuevos', () => {
    expect(normalizarWidgets({ derecha: ['clima', 'viejo', 'clima'], ocultos: ['clima', 'noticias'] }))
      .toEqual({ izquierda: [], derecha: ['clima'], ocultos: ['noticias'] });
    expect(normalizarWidgets({ ocultos: ['clima'] })).toEqual({ izquierda: ['noticias'], derecha: [], ocultos: ['clima'] });
  });
  it('cambia de lado, oculta y ordena', () => {
    const juntos = ponerWidget(fabrica, 'clima', 'izquierda');
    expect(juntos).toEqual({ izquierda: ['noticias', 'clima'], derecha: [], ocultos: [] });
    expect(subirWidget(juntos, 'clima').izquierda).toEqual(['clima', 'noticias']);
    expect(subirWidget(juntos, 'noticias')).toBe(juntos);
    expect(ponerWidget(juntos, 'clima', 'izquierda')).toBe(juntos);
    expect(ladoDe(ponerWidget(juntos, 'clima', 'ocultos'), 'clima')).toBe('ocultos');
  });
});
