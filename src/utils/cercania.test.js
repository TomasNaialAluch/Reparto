import { describe, expect, it } from 'vitest';
import { revisarCercania } from './cercania';
import { linkDesdeAca } from './mapaReparto';

const ana = { id: 'ana', lat: -34.6, lng: -58.5 };
const beto = { id: 'beto', lat: -34.7, lng: -58.5 };
const a = (metros) => ({ lat: -34.6 - metros / 111195, lng: -58.5, precision: 10 });
const MIN = 60_000;

describe('cercanía a los clientes', () => {
  it('avisa una vez al acercarse y pregunta una vez al irse, si paró', () => {
    let r = revisarCercania({}, [ana, beto], a(900), 0);
    expect([r.llegando, r.seFue]).toEqual([[], []]);
    r = revisarCercania(r.estado, [ana, beto], a(200), 0);
    expect(r.llegando).toEqual([ana]);
    r = revisarCercania(r.estado, [ana, beto], a(20), 5 * MIN);
    expect([r.llegando, r.seFue]).toEqual([[], []]);
    r = revisarCercania(r.estado, [ana, beto], a(300), 6 * MIN);
    expect([r.llegando, r.seFue]).toEqual([[], []]);
    r = revisarCercania(r.estado, [ana, beto], a(500), 7 * MIN);
    expect(r.seFue).toEqual([ana]);
    r = revisarCercania(r.estado, [ana, beto], a(900), 8 * MIN);
    expect(r.seFue).toEqual([]);
    expect(revisarCercania(r.estado, [ana, beto], a(100), 9 * MIN).llegando).toEqual([ana]); // volvió
  });
  it('si pasa de largo no pregunta, y a uno que no es el próximo lo avisa recién en la puerta', () => {
    const r = revisarCercania({}, [ana], a(200), 0);
    expect(revisarCercania(r.estado, [ana], a(600), MIN).seFue).toEqual([]);
    expect(revisarCercania({}, [beto, ana], a(200), 0).llegando).toEqual([]);
    expect(revisarCercania({}, [beto, ana], a(50), 0).llegando).toEqual([ana]);
  });
  it('si ya se entregó no pregunta, y no se guía por un punto impreciso ni por paradas sin ubicar', () => {
    expect(revisarCercania({ ana: { desde: 0 } }, [beto], a(900), 9 * MIN).seFue).toEqual([]);
    expect(revisarCercania({}, [ana], { ...a(10), precision: 800 }).llegando).toEqual([]);
    expect(revisarCercania({}, [{ id: 'x', lat: null, lng: null }], a(0)).llegando).toEqual([]);
  });
  it('arma el link de Google Maps desde donde está, con hasta 10 paradas', () => {
    const u = new URL(linkDesdeAca([ana, { lat: null }, beto]));
    expect([u.searchParams.get('origin'), u.searchParams.get('waypoints'), u.searchParams.get('destination')]).toEqual([null, '-34.6,-58.5', '-34.7,-58.5']);
    expect(new URL(linkDesdeAca(Array(14).fill(ana))).searchParams.get('waypoints').split('|')).toHaveLength(9);
    expect(linkDesdeAca([{ lat: null }])).toBe(null);
  });
});
