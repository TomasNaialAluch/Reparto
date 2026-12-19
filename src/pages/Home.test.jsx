// @vitest-environment node
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../components/avisos/PanelAvisos', () => ({ default: () => <div>avisos</div> }));
vi.mock('../components/home/MisAccesos', () => ({ default: () => <div>accesos</div> }));
vi.mock('../components/home/home.css', () => ({}));

import Home from './Home';

describe('Home', () => {
  const html = renderToStaticMarkup(<MemoryRouter><Home /></MemoryRouter>);

  it('tiene un título principal y un título por cada bloque de opciones', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<h2/g)).toHaveLength(3);
    ['Para hoy', 'Plata y cuentas', 'Más'].forEach((t) => expect(html).toContain(t));
  });

  it('muestra los avisos y los accesos antes que las opciones', () => {
    expect(html.indexOf('avisos')).toBeLessThan(html.indexOf('accesos'));
    expect(html.indexOf('accesos')).toBeLessThan(html.indexOf('Para hoy'));
  });

  it('deja Home AI dentro del último bloque', () => {
    const ultimo = html.slice(html.lastIndexOf('<section'));
    expect(ultimo).toContain('Home AI');
    expect(html.match(/Home AI/g)).toHaveLength(1);
  });
});

describe('Home candado', () => {
  it('marca solo Facturación con el candado', () => {
    const html = renderToStaticMarkup(<MemoryRouter><Home /></MemoryRouter>);
    expect(html.match(/Hay que iniciar sesión/g)).toHaveLength(1);
    const tecla = html.slice(html.indexOf('href="/facturacion"'));
    expect(tecla.indexOf('Hay que iniciar sesión')).toBeLessThan(tecla.indexOf('</a>'));
  });
});
