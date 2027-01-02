// @vitest-environment node
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../components/avisos/PanelAvisos', () => ({ default: () => <div>avisos</div> }));
vi.mock('../components/avisos/CampanaAvisos', () => ({ default: () => <button type="button">campana</button> }));
vi.mock('../components/home/MisAccesos', () => ({ default: () => <div>accesos</div> }));
vi.mock('../components/home/home.css', () => ({}));
vi.mock('../components/home/widgets/datos', () => ({ HORA: 3600e3, traerClima: async () => null, traerNoticias: async () => null }));
vi.mock('../components/home/useDisenoHome', () => ({ useDisenoHome: () => ({ guardado: null, esAdmin: false }) }));
vi.mock('../contexts/FirebaseContext', () => ({ useAcceso: () => ({ listo: false, permisos: [], esGerente: false }) }));

import Home, { HomeVista } from './Home';

describe('Home', () => {
  const html = renderToStaticMarkup(<MemoryRouter><Home /></MemoryRouter>);

  it('tiene un título principal y un título por cada bloque de opciones', () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<h2/g)).toHaveLength(3);
    ['Para hoy', 'Cuentas y saldos', 'Más'].forEach((t) => expect(html).toContain(t));
  });

  it('muestra los avisos y los accesos antes que las opciones', () => {
    expect(html.indexOf('avisos')).toBeLessThan(html.indexOf('accesos'));
    expect(html.indexOf('accesos')).toBeLessThan(html.indexOf('Para hoy'));
  });

  it('deja Home AI dentro del último bloque', () => {
    const ultimo = html.slice(html.lastIndexOf('<section class="home-seccion"'));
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

const pagina = (props) => renderToStaticMarkup(<MemoryRouter><HomeVista {...props} /></MemoryRouter>);

describe('Home editable', () => {
  it('el botón Editar inicio se ve siempre; sin cuenta de administración avisa cómo entrar', () => {
    expect(pagina({ esAdmin: false })).toContain('Editar inicio');
    expect(pagina({ esAdmin: true })).toContain('Editar inicio');
    expect(pagina({ esAdmin: false })).not.toContain('Ahora estás como invitado');
  });

  it('muestra el diseño guardado: títulos nuevos, botones ocultos y filas vacías fuera', () => {
    const guardado = {
      bloques: [
        { clave: 'a', titulo: 'Lo que más usan', ids: ['/pedidos', '/bot', '/hoy', '/saldo-proveedores', '/contactos', '/zonas', '/entregas', '/operario', '/chofer', '/equipo', '/cuentas-clientes', '/transferencias', 'gestion-semanal', '/facturacion', 'herramientas', 'gestion', 'home-ai'] },
        { clave: 'b', titulo: 'Fila vacía', ids: [] },
      ],
      ocultos: ['/reparto'],
    };
    const html = pagina({ guardado });
    expect(html).toContain('Lo que más usan');
    expect(html).not.toContain('Fila vacía');
    expect(html.indexOf('Pedidos')).toBeLessThan(html.indexOf('Hoja del día'));
    expect(html).not.toContain('Mi Reparto</span>');
  });

  it('el editor muestra el Inicio con filas y botones agarrables, la bandeja de ocultos y las acciones', () => {
    const html = pagina({ esAdmin: true, editandoInicial: true });
    ['Editar inicio', 'Guardar', 'Cancelar', 'Volver a lo original', 'Agregar fila', 'Botones ocultos', 'Mover la fila Para hoy', 'Ocultar Facturación'].forEach((t) => expect(html).toContain(t));
    expect(html).toContain('aria-label="Nombre de la fila"');
    expect(html).toContain('Hay que iniciar sesión');
  });

  it('mantiene el candado de Facturación', () => {
    expect(pagina({}).match(/Hay que iniciar sesión/g)).toHaveLength(1);
  });
});

describe('Inicio sin vista Tablero', () => {
  it('no ofrece el selector Opciones / Tablero', () => {
    const html = pagina({});
    expect(html).not.toContain('Tablero');
    expect(html).not.toMatch(/>Opciones</);
  });
});

describe('Home con widgets', () => {
  it('de fábrica: noticias antes de las opciones y clima después', () => {
    const html = pagina({});
    expect(html.indexOf('aria-label="Noticias"')).toBeLessThan(html.indexOf('Para hoy'));
    expect(html.indexOf('aria-label="Clima de la semana"')).toBeGreaterThan(html.indexOf('Para hoy'));
  });

  it('lo que se sacó no aparece, y sin nada a la derecha no queda la columna vacía', () => {
    const html = pagina({ guardado: { widgets: { izquierda: [], derecha: [], ocultos: ['clima', 'noticias'] } } });
    expect(html).not.toContain('aria-label="Noticias"');
    expect(html).not.toContain('home-con-derecha');
  });

  it('el editor deja elegir el lado de cada uno', () => {
    const html = pagina({ esAdmin: true, editandoInicial: true });
    ['Widgets', 'Clima de la semana', 'Izquierda', 'Derecha', 'No mostrar'].forEach((t) => expect(html).toContain(t));
  });
});
