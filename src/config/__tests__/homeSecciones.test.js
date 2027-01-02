import { describe, it, expect } from 'vitest';
import { agruparHome, SECCIONES_HOME } from '../homeSecciones';
import { NAV_ITEMS } from '../navItems';

const idDe = (it) => it.key || it.path;

describe('agruparHome', () => {
  it('muestra cada opción del menú una sola vez', () => {
    const ids = agruparHome(NAV_ITEMS).flatMap((g) => g.items.map(idDe));
    expect(ids.sort()).toEqual(NAV_ITEMS.map(idDe).sort());
  });

  it('respeta el orden y los títulos de los bloques', () => {
    const grupos = agruparHome(NAV_ITEMS);
    expect(grupos.map((g) => g.titulo)).toEqual(['Para hoy', 'Cuentas y saldos', 'Más']);
    expect(grupos[0].items.map(idDe)).toEqual(['/hoy', '/pedidos', '/bot', '/reparto']);
  });

  it('no pierde una opción nueva que todavía no está en ningún bloque', () => {
    const nueva = { path: '/algo-nuevo', label: 'Algo nuevo' };
    const grupos = agruparHome([...NAV_ITEMS, nueva]);
    const ultimo = grupos[grupos.length - 1].items;
    expect(ultimo[ultimo.length - 1]).toBe(nueva);
  });

  it('esconde los bloques que quedan vacíos', () => {
    const soloHoy = NAV_ITEMS.filter((it) => it.path === '/hoy');
    expect(agruparHome(soloHoy).map((g) => g.clave)).toEqual(['dia']);
  });

  it('todas las opciones tienen ícono y nombre', () => {
    NAV_ITEMS.forEach((it) => { expect(typeof it.Icon, it.label).toBe('function'); expect(it.label).toBeTruthy(); });
  });

  it('todas las opciones de los bloques existen en el menú', () => {
    const existentes = NAV_ITEMS.map(idDe);
    SECCIONES_HOME.flatMap((s) => s.opciones).forEach((id) => expect(existentes).toContain(id));
  });
});
