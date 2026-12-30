import { describe, expect, it } from 'vitest';
import { boletaIdDeAccion, enlaceMail, opcionesDeEnvio, sumarDictado } from './comprobanteCelu';

const ok = { tipo: 'app', estado: 'ejecutada' };

describe('boletaIdDeAccion', () => {
  it('toma la boleta recién creada', () => {
    expect(boletaIdDeAccion({ ...ok, kind: 'boleta_nueva', resultado: { boletaId: 'b9' } })).toBe('b9');
  });
  it('toma la boleta de una factura de una sola boleta propia', () => {
    expect(boletaIdDeAccion({ ...ok, kind: 'factura', datos: { boletaIds: ['b1'] } })).toBe('b1');
  });
  it('no ofrece nada si son varias boletas o es una fila de Mi Reparto', () => {
    expect(boletaIdDeAccion({ ...ok, kind: 'factura', datos: { boletaIds: ['b1', 'b2'] } })).toBeNull();
    expect(boletaIdDeAccion({ ...ok, kind: 'factura', datos: { boletaIds: ['reparto_r1_b'] } })).toBeNull();
  });
  it('no ofrece nada mientras no se confirmó', () => {
    expect(boletaIdDeAccion({ tipo: 'app', estado: 'pendiente', kind: 'boleta_nueva', resultado: { boletaId: 'b9' } })).toBeNull();
    expect(boletaIdDeAccion({ ...ok, kind: 'gasto' })).toBeNull();
  });
});

describe('opcionesDeEnvio', () => {
  it('junta los teléfonos sin repetir y valida el mail', () => {
    const ficha = { contacto: { telefono: '11 5555-1234', telefonosExtra: [] }, fiscal: { email: 'don@julio.com' } };
    const { telefonos, mail } = opcionesDeEnvio(ficha, '11 5555 1234');
    expect(telefonos).toHaveLength(1);
    expect(telefonos[0].nombre).toBe('del pedido');
    expect(mail).toBe('don@julio.com');
  });
  it('un mail mal escrito no cuenta', () => {
    expect(opcionesDeEnvio({ fiscal: { email: 'no-es-mail' } }).mail).toBe('');
  });
});

describe('sumarDictado', () => {
  it('completa el atajo sin pisarlo', () => {
    expect(sumarDictado('Facturale a ', ' don Julio 30 kilos')).toBe('Facturale a don Julio 30 kilos');
    expect(sumarDictado('', 'hola')).toBe('hola');
    expect(sumarDictado('hola', '')).toBe('hola');
  });
});

describe('enlaceMail', () => {
  it('arma el enlace con asunto y texto', () => {
    const e = enlaceMail({ mail: 'a@b.com', cliente: 'Don Julio', fecha: '30/12/2026' });
    expect(e.startsWith('mailto:a@b.com?subject=')).toBe(true);
    expect(decodeURIComponent(e)).toContain('Hola Don Julio');
  });
});
