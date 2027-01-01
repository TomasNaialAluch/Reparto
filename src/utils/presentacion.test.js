import { describe, it, expect } from 'vitest';
import { armarPresentacion, diaArgentina, escenaClima, escenaDolar, escenasNoticias, fotoDeCorte, leTocaHablar } from './presentacion';
import { enPalabras, kilosHablados, pesosHablados } from './numeroHablado';
import { normalizarAjustes } from './pantallaNegocio';

const AHORA = Date.parse('2026-12-30T09:00:00Z'); // miércoles 30, 6 de la mañana en Argentina
const dia = (fecha, estado) => ({ fecha, estado, min: 18, max: 29.6 });
const semana = (hoy, sabado = 'nublado') => ({ generado: AHORA - 3600e3, dias: [dia('2026-12-30', hoy), dia('2026-12-31', 'lluvia'), dia('2027-01-01', 'nublado'), dia('2027-01-02', sabado)] });

describe('clima', () => {
  it('con sol lo comenta, y nunca nombra la lluvia', () => {
    const t = escenaClima(semana('sol', 'sol'), AHORA).texto;
    expect(t).toBe('¡Qué lindo día! Hoy está soleado, con una máxima de 30 grados. Y el sábado también viene con sol: ideal para un asado.');
    expect(t).not.toMatch(/lluv|llov/i);
  });
  it('si llueve se muestra, sin voz', () => {
    const e = escenaClima(semana('lluvia', 'sol'), AHORA);
    expect(e.texto).toBe('');
    expect(e.dias).toHaveLength(4);
  });
  it('viejo o sin el día de hoy, no aparece', () => {
    expect(escenaClima({ ...semana('sol'), generado: AHORA - 20 * 3600e3 }, AHORA)).toBeNull();
    expect(escenaClima(semana('sol'), AHORA + 24 * 3600e3)).toBeNull();
    expect(escenaClima(null, AHORA)).toBeNull();
  });
});

describe('dólar y noticias', () => {
  const of = { casa: 'oficial', compra: 1605, venta: 1655, fechaActualizacion: '2026-12-29T21:55:00Z' };
  it('dólar: sin voz, y afuera si es viejo', () => {
    expect(escenaDolar([of], AHORA).texto).toBe('');
    expect(escenaDolar([{ ...of, fechaActualizacion: '2026-12-20T00:00:00Z' }], AHORA)).toBeNull();
    expect(escenaDolar(null, AHORA)).toBeNull();
  });
  const n = { fecha: '2026-12-30', items: [{ id: 'a', tema: 'carne', titulo: 'T', resumen: 'R.', fuente: 'Infocampo' }, { id: 'b', tema: 'gobierno', titulo: 'T', resumen: 'R.', fuente: 'La Nación' }] };
  it('dice la fuente, saca las ocultas y las de ayer', () => {
    expect(escenasNoticias(n, [], AHORA)[0].texto).toBe('R. Lo informó Infocampo.');
    expect(escenasNoticias(n, ['a'], AHORA).map((e) => e.id)).toEqual(['noticia-b']);
    expect(escenasNoticias({ ...n, fecha: '2026-12-29' }, [], AHORA)).toEqual([]);
  });
});

describe('presentación', () => {
  it('lo que no está publicado viene apagado', () => {
    const partes = armarPresentacion(undefined, {}, AHORA).map((e) => e.parte);
    expect(partes).not.toContain('cuenta');
    expect(partes).not.toContain('seguimiento');
    expect(partes).toContain('rosita');
  });
  it('empieza y termina con el QR', () => {
    const l = armarPresentacion({ cuenta: true, seguimiento: true }, {}, AHORA);
    expect([l[0].tipo, l.at(-1).tipo]).toEqual(['qr', 'qr']);
    expect(l.map((e) => e.id)).toContain('seguimiento');
  });
  it('habla cada tanto, o nunca', () => {
    expect(leTocaHablar({ vozPublicidad: true, cadaMin: 10 }, AHORA - 5 * 60e3, AHORA)).toBe(false);
    expect(leTocaHablar({ vozPublicidad: true, cadaMin: 10 }, AHORA - 10 * 60e3, AHORA)).toBe(true);
    expect(leTocaHablar({ vozPublicidad: false, cadaMin: 0 }, 0, AHORA)).toBe(false);
  });
  it('ajustes viejos sin estos datos usan los iniciales', () => {
    const a = normalizarAjustes({ segundos: 20 });
    expect([a.cadaMin, a.volumen, a.partes.cuenta]).toEqual([10, 0.8, false]);
    expect(normalizarAjustes({ cadaMin: 0, volumen: 0 })).toMatchObject({ cadaMin: 0, volumen: 0 });
  });
  it('el día es el de Argentina', () => { expect(diaArgentina(Date.parse('2026-12-30T01:00:00Z'))).toBe('2026-12-29'); });
});

describe('números hablados', () => {
  it('pesos', () => {
    expect(pesosHablados(1080000)).toBe('un millón ochenta mil pesos');
    expect(pesosHablados(2000000)).toBe('dos millones de pesos');
    expect(pesosHablados(21001.5)).toBe('veintiún mil un pesos con cincuenta centavos');
    expect(pesosHablados(131250)).toBe('ciento treinta y un mil doscientos cincuenta pesos');
    expect(enPalabras(100)).toBe('cien');
    expect(enPalabras(1231)).toBe('mil doscientos treinta y uno');
  });
  it('kilos', () => {
    expect(kilosHablados(10.5)).toBe('diez kilos y medio');
    expect(kilosHablados(1)).toBe('un kilo');
    expect(kilosHablados(3.25)).toBe('tres kilos doscientos cincuenta');
    expect(kilosHablados(2.05)).toBe('dos kilos cincuenta gramos');
    expect(kilosHablados(0.25)).toBe('doscientos cincuenta gramos');
  });
});

describe('fotoDeCorte', () => {
  it('encuentra la foto por el nombre, con o sin tildes y con agregados', () => {
    expect(fotoDeCorte('Bondiola s/hueso')).toBe('p-bondiola');
    expect(fotoDeCorte('CARRE')).toBe('p-carre');
    expect(fotoDeCorte('Salchicha fresca')).toBe('p-salchicha-fresca');
  });
  it('sin foto propia no pone la de otro corte', () => {
    ['Asado', 'Vacío', 'Salchicha de Viena', 'Matambre', ''].forEach((n) => expect(fotoDeCorte(n)).toBe(''));
  });
});
