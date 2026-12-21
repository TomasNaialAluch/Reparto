import { describe, it, expect } from 'vitest';
import {
  disenoOriginal, normalizar, agruparHome, moverAlBloque, moverEnBloque, ocultar,
  renombrarBloque, agregarBloque, borrarBloque, moverBloque, ID_HOME_AI, idDe, moverTecla, dondeEsta,
} from '../homeSecciones';
import { NAV_ITEMS } from '../navItems';

const CATALOGO = [...NAV_ITEMS, { path: '/home-ai', key: ID_HOME_AI, label: 'Home AI' }];
const todos = (d) => [...d.bloques.flatMap((b) => b.ids), ...d.ocultos];

describe('diseño del Inicio', () => {
  it('el original tiene todas las opciones una sola vez, con Home AI en el último bloque', () => {
    const d = normalizar(null, CATALOGO);
    expect(todos(d).sort()).toEqual(CATALOGO.map(idDe).sort());
    expect(d.bloques.at(-1).ids).toContain(ID_HOME_AI);
  });

  it('normalizar saca lo que ya no existe y lo repetido, y no pierde opciones nuevas', () => {
    const viejo = { bloques: [{ clave: 'a', titulo: 'A', ids: ['/hoy', '/hoy', '/borrada'] }], ocultos: ['/pedidos'] };
    const d = normalizar(viejo, CATALOGO);
    expect(d.bloques[0].ids.filter((x) => x === '/hoy')).toHaveLength(1);
    expect(todos(d)).not.toContain('/borrada');
    expect(todos(d).sort()).toEqual(CATALOGO.map(idDe).sort());
  });

  it('mover a otro bloque, ordenar, ocultar y mostrar', () => {
    let d = disenoOriginal();
    d = moverAlBloque(d, '/hoy', 'mas');
    expect(d.bloques.find((b) => b.clave === 'dia').ids).not.toContain('/hoy');
    expect(d.bloques.find((b) => b.clave === 'mas').ids.at(-1)).toBe('/hoy');
    d = moverEnBloque(d, '/pedidos', 1);
    expect(d.bloques.find((b) => b.clave === 'dia').ids).toEqual(['/bot', '/pedidos', '/reparto']);
    d = ocultar(d, '/pedidos');
    expect(d.ocultos).toEqual(['/pedidos']);
    d = moverAlBloque(d, '/pedidos', 'dia');
    expect(d.ocultos).toEqual([]);
    expect(todos(d).sort()).toEqual(todos(disenoOriginal()).sort());
  });

  it('no se pasa de los bordes al ordenar', () => {
    const d = disenoOriginal();
    expect(moverEnBloque(d, '/hoy', -1)).toEqual(d);
    expect(moverBloque(d, 'dia', -1)).toEqual(d);
  });

  it('renombrar, agregar, ordenar y borrar filas; lo de una fila borrada queda oculto', () => {
    let d = renombrarBloque(disenoOriginal(), 'dia', 'Lo de siempre');
    expect(d.bloques[0].titulo).toBe('Lo de siempre');
    d = agregarBloque(d, 'x', 'Mostrador');
    expect(d.bloques.at(-1)).toEqual({ clave: 'x', titulo: 'Mostrador', ids: [] });
    d = moverBloque(d, 'x', -1);
    expect(d.bloques.map((b) => b.clave)).toEqual(['dia', 'plata', 'x', 'mas']);
    d = borrarBloque(d, 'dia');
    expect(d.bloques.map((b) => b.clave)).not.toContain('dia');
    expect(d.ocultos).toEqual(['/hoy', '/pedidos', '/bot', '/reparto']);
  });

  it('los cambios no modifican el diseño anterior', () => {
    const d = disenoOriginal();
    const copia = JSON.parse(JSON.stringify(d));
    moverAlBloque(d, '/hoy', 'mas'); ocultar(d, '/hoy'); borrarBloque(d, 'dia');
    expect(d).toEqual(copia);
  });

  it('agruparHome respeta ocultos y esconde filas vacías', () => {
    const d = ocultar(agregarBloque(disenoOriginal(), 'v', 'Vacía'), '/hoy');
    const grupos = agruparHome(CATALOGO, d);
    expect(grupos.map((g) => g.clave)).not.toContain('v');
    expect(grupos[0].items.map(idDe)).toEqual(['/pedidos', '/bot', '/reparto']);
  });

  it('moverTecla pone el botón en el lugar pedido, en otra fila o en ocultos', () => {
    let d = moverTecla(disenoOriginal(), '/hoy', 'plata', 1);
    expect(d.bloques.find((b) => b.clave === 'plata').ids.slice(0, 2)).toEqual(['/saldo-proveedores', '/hoy']);
    expect(dondeEsta(d, '/hoy')).toBe('plata');
    d = moverTecla(d, '/hoy', 'ocultos');
    expect(d.ocultos).toEqual(['/hoy']);
    expect(dondeEsta(d, '/hoy')).toBe('ocultos');
    d = moverTecla(d, '/hoy', 'dia', 0);
    expect(d.bloques[0].ids[0]).toBe('/hoy');
    expect(todos(d).sort()).toEqual(todos(disenoOriginal()).sort());
    expect(moverTecla(d, '/hoy', 'noexiste')).toBe(d);
  });
});
