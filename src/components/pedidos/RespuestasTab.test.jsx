// @vitest-environment node
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('../../hooks/useHistorialPaginado', () => ({
  useHistorialPaginado: () => ({ items: [], cargando: false, hayMas: false, error: null, cargarMas: () => {}, quitar: () => {} }),
}));

import RespuestasTab from './RespuestasTab';

const hacer = (n) => Array.from({ length: n }, (_, i) => ({
  id: `m${i}`, cliente: `Cliente ${i}`, texto: i % 4 === 0 ? 'hola' : `${i + 1} kg de pollo`, creada: new Date(2026, 11, 29, 8, i % 60).toISOString(), origen: 'whatsapp',
}));

describe('RespuestasTab con mucho volumen', () => {
  const html = renderToStaticMarkup(<RespuestasTab nuevos={hacer(300)} totalNuevos={1234} onPasarAPedido={() => {}} onDescartarVarios={() => {}} />);

  it('separa pedidos de charla y cuenta cada grupo', () => {
    expect(html).toContain('Parecen pedidos (225)');
    expect(html).toContain('Otros (saludos, charla) (75)');
  });
  it('dibuja una sola página (25 filas), no las 300', () => {
    expect(html.match(/type="checkbox"/g)).toHaveLength(26); // 25 filas + "elegir la página"
    expect(html).toContain('Página 1 de 9');
  });
  it('avisa cuántas hay en total aunque solo se tengan a mano 300', () => {
    expect(html).toContain('1.234');
    expect(html).toContain('se muestran 300');
  });
});
