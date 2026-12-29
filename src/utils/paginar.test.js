import { describe, expect, it } from 'vitest';
import { coincide, filtrarPorTexto, paginar } from './paginar';

describe('coincide', () => {
  it('ignora tildes y mayúsculas', () => expect(coincide('José Pérez', 'jose perez')).toBe(true));
  it('pide todas las palabras, en cualquier orden', () => {
    expect(coincide('Tomás Naial Aluch', 'aluch tomas')).toBe(true);
    expect(coincide('Tomás Naial Aluch', 'aluch pedro')).toBe(false);
  });
  it('una búsqueda vacía deja pasar todo', () => expect(coincide('algo', '  ')).toBe(true));
});

describe('filtrarPorTexto', () => {
  it('filtra por el texto que diga textoDe', () => {
    const lista = [{ n: 'Ana' }, { n: 'Beto' }];
    expect(filtrarPorTexto(lista, 'be', (x) => x.n)).toEqual([{ n: 'Beto' }]);
    expect(filtrarPorTexto(lista, '', (x) => x.n)).toBe(lista);
  });
});

describe('paginar', () => {
  const cien = Array.from({ length: 100 }, (_, i) => i);
  it('devuelve la página pedida', () => {
    const p = paginar(cien, 2, 30);
    expect(p.items[0]).toBe(30);
    expect(p).toMatchObject({ pagina: 2, paginas: 4, total: 100, desde: 31, hasta: 60 });
  });
  it('la última página es más corta', () => expect(paginar(cien, 4, 30).items).toHaveLength(10));
  it('una página que ya no existe cae en la última', () => expect(paginar(cien.slice(0, 10), 9, 30).pagina).toBe(1));
  it('una lista vacía tiene una página y nada para mostrar', () => {
    expect(paginar([], 1, 30)).toMatchObject({ paginas: 1, total: 0, desde: 0, hasta: 0 });
  });
});
