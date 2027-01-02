// @vitest-environment node
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';

vi.mock('./datos', () => ({ HORA: 3600e3 }));
import { ClimaVista } from './WidgetClima';
import { NoticiasVista } from './WidgetNoticias';
import { temperaturaAhora } from '../../../utils/clima';

const AHORA = Date.parse('2027-01-02T12:00:00Z');
const nota = (id, horas) => ({ id, titulo: `Nota ${id}`, link: `https://e.com/${id}`, fuente: 'Ámbito', fecha: AHORA - horas * 3600e3 });

describe('widget del clima', () => {
  const dias = [{ fecha: '2027-01-01', min: 1, max: 2, estado: 'sol' }, { fecha: '2027-01-02', min: 20, max: 31, estado: 'sol' }, { fecha: '2027-01-03', min: 18, max: 25, estado: 'lluvia' }];
  it('muestra desde hoy, con la temperatura de ahora', () => {
    const h = html(<ClimaVista dato={{ dias, actual: 0 }} estado="listo" hoy="2027-01-02" />);
    expect(h).toContain('<b>Hoy</b>');
    expect(h).toContain('<b>Domingo</b>');
    expect(h).toContain('<strong>0°</strong>');
    expect(h).not.toContain('Viernes');
  });
  it('avisa mientras carga y cuando falla', () => {
    expect(html(<ClimaVista dato={null} estado="cargando" hoy="2027-01-02" />)).toContain('Cargando');
    expect(html(<ClimaVista dato={null} estado="error" hoy="2027-01-02" />)).toContain('No se pudo traer');
  });
  it('la temperatura de ahora sale del punto más cercano', () => {
    const p = (time, t) => ({ time, data: { instant: { details: { air_temperature: t } } } });
    const json = { properties: { timeseries: [p('2027-01-02T11:00:00Z', 20), p('2027-01-02T12:00:00Z', 21.6), p('2027-01-02T13:00:00Z', 24)] } };
    expect(temperaturaAhora(json, AHORA + 6e5)).toBe(22);
    expect(temperaturaAhora(json, AHORA + 9 * 3600e3)).toBe(null);
  });
});

describe('widget de noticias', () => {
  const dato = { temas: { carne: [nota('c1', 0.5), nota('c2', 5), nota('c3', 30)], politica: [nota('p1', 50)] } };
  it('en Todo van dos por tema; los temas sin notas no aparecen', () => {
    const h = html(<NoticiasVista dato={dato} estado="listo" ahora={AHORA} />);
    ['Nota c1', 'Nota c2', 'Nota p1', 'recién', 'hace 5 h', 'hace 2 días', 'Política'].forEach((t) => expect(h).toContain(t));
    expect(h).not.toContain('Nota c3');
    expect(h).not.toContain('Mercado');
  });
  it('al elegir un tema se ven todas las suyas', () => {
    const h = html(<NoticiasVista dato={dato} estado="listo" ahora={AHORA} inicial="carne" />);
    expect(h).toContain('Nota c3');
    expect(h).not.toContain('Nota p1');
  });
});
