import { describe, expect, it } from 'vitest';
import { armarPedido, OTRAS, PRINCIPALES } from './tareas';
import { boletaIdDeAccion, enlaceWhatsApp, destinoDelChat, enlaceMail, errorDelChat, invitacion, mailDeFicha, sumarDictado } from './comprobanteCelu';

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
  it('toma la boleta que dejó una acción general, salvo que ya fuera mandarla', () => {
    expect(boletaIdDeAccion({ ...ok, kind: 'arbol', accion: 'boleta_corregir', resultado: { boletaId: 'b1' } })).toBe('b1');
    expect(boletaIdDeAccion({ ...ok, kind: 'arbol', accion: 'boleta_al_chat', resultado: { boletaId: 'b1' } })).toBeNull();
    expect(boletaIdDeAccion({ ...ok, kind: 'arbol', accion: 'boleta_borrar', resultado: {} })).toBeNull();
  });
  it('no ofrece nada mientras no se confirmó', () => {
    expect(boletaIdDeAccion({ tipo: 'app', estado: 'pendiente', kind: 'boleta_nueva', resultado: { boletaId: 'b9' } })).toBeNull();
    expect(boletaIdDeAccion({ ...ok, kind: 'gasto' })).toBeNull();
  });
});

describe('chat de La Trinidad', () => {
  it('nombra a quién le llegó', () => {
    expect(destinoDelChat([{ nombre: 'Julio' }])).toBe('Julio');
    expect(destinoDelChat([{ nombre: 'Julio' }, { nombre: 'Ana' }, { nombre: 'Leo' }])).toBe('Julio y 2 más');
  });
  it('la invitación termina con el link de la cuenta', () => {
    expect(invitacion('Don Julio').split(' ').at(-1)).toBe('https://frigorificolatrinidad.com.ar/cuenta');
  });
  it('si se corta la conexión no afirma que no se mandó', () => {
    expect(errorDelChat({ code: 'functions/unavailable' })).toMatch(/ver si llegó/);
    expect(errorDelChat({ code: 'functions/not-found', message: 'not-found' })).toMatch(/todavía no está disponible/);
    expect(errorDelChat({ code: 'functions/not-found', message: 'No encontramos esa boleta.' })).toBe('No encontramos esa boleta.');
    expect(errorDelChat({ code: 'functions/failed-precondition', message: 'La boleta está anulada.' })).toBe('La boleta está anulada.');
  });
});

describe('mailDeFicha', () => {
  it('toma el mail de la ficha y descarta uno mal escrito', () => {
    expect(mailDeFicha({ fiscal: { email: 'don@julio.com' } })).toBe('don@julio.com');
    expect(mailDeFicha({ fiscal: { email: 'no-es-mail' } })).toBe('');
    expect(mailDeFicha(null)).toBe('');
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

describe('enlaceWhatsApp', () => {
  it('abre wa.me solo si hay número', () => {
    expect(enlaceWhatsApp({ numero: '+54 9 11 5555-1234', texto: 'Hola, ¿qué tal?' })).toBe('https://wa.me/5491155551234?text=Hola%2C%20%C2%BFqu%C3%A9%20tal%3F');
    expect(enlaceWhatsApp(null)).toBe('');
  });
});

describe('tareas del inicio', () => {
  it('pocas opciones a la vez y cada una dice qué contestar', () => {
    expect(PRINCIPALES.length).toBeLessThanOrEqual(3);
    expect(OTRAS.length).toBeLessThanOrEqual(4);
    [...PRINCIPALES, ...OTRAS].filter((t) => !t.directo).forEach((t) => expect(t.pregunta && t.ejemplo).toBeTruthy());
  });
  it('el mensaje lleva la tarea y lo que dijo la persona', () => {
    expect(armarPedido(PRINCIPALES[0], ' don Julio 30 de nalga ')).toBe('Quiero hacer una boleta: don Julio 30 de nalga');
    expect(armarPedido(null, 'son 20 kilos')).toBe('son 20 kilos');
  });
});
