import { describe, expect, it } from 'vitest';
import { armarRecorrido, enOrdenDelRecorrido } from './recorridoReparto';

const deposito = { lat: -34.65, lng: -58.5 };
const fichas = {
  cerca: { id: 'cerca', direccion: 'Cerca 1', domicilioFiscal: 'Fiscal 9', ubicacion: { lat: -34.651, lng: -58.5 } },
  medio: { id: 'medio', contacto: { direccion: 'Medio 2', ubicacion: { lat: -34.66, lng: -58.5 } } },
  lejos: { id: 'lejos', direccion: 'Lejos 3', ubicacion: { lat: -34.7, lng: -58.5 } },
  sin: { id: 'sin', fiscal: { domicilioFiscal: 'Fiscal 4' } },
};
const ped = (id, clienteId) => ({ id, clienteId, cliente: `${clienteId} · 11 5555` });
const fichaDe = (p) => fichas[p.clienteId];

describe('recorrido del reparto', () => {
  const pedidos = [ped('1', 'sin'), ped('2', 'lejos'), ped('3', 'cerca'), ped('4', 'medio'), ped('5', 'lejos')];
  it('ordena por cercanía, con la dirección de entrega, y deja al final lo que no está en el mapa', async () => {
    const r = await armarRecorrido({ pedidos, fichaDe, deposito });
    expect(r.paradas.map((p) => p.id)).toEqual(['3', '4', '2', '5', '1']);
    expect(r.paradas[0]).toMatchObject({ nombre: 'cerca', detalle: 'Cerca 1' });
    expect(r.paradas[1].detalle).toBe('Medio 2');
    expect(r.paradas[4]).toMatchObject({ detalle: 'Fiscal 4', lat: null, lng: null });
    expect(r.sinUbicar).toBe(1);
  });
  it('usa el orden de Google si contesta, y el propio si falla', async () => {
    const alReves = await armarRecorrido({ pedidos, fichaDe, deposito, ordenar: async (ps) => [...ps].reverse() });
    expect(alReves.paradas.map((p) => p.id)).toEqual(['4', '3', '2', '5', '1']);
    const falla = await armarRecorrido({ pedidos, fichaDe, deposito, ordenar: async () => { throw new Error('x'); } });
    expect(falla.paradas.map((p) => p.id)).toEqual(['3', '4', '2', '5', '1']);
  });
  it('anda sin punto de salida, sin fichas y sin pedidos', async () => {
    expect((await armarRecorrido({ pedidos, fichaDe, deposito: null })).paradas).toHaveLength(5);
    expect((await armarRecorrido({ pedidos: [ped('1', 'x')], fichaDe: () => null, deposito })).paradas[0].detalle).toBe('');
    expect((await armarRecorrido({ pedidos: [], fichaDe, deposito })).paradas).toEqual([]);
  });
  it('ordena otras filas igual que el recorrido', () => {
    const r = { paradas: [{ id: 'b' }, { id: 'a' }] };
    expect(enOrdenDelRecorrido([{ id: 'a' }, { id: 'nuevo' }, { id: 'b' }], r).map((x) => x.id)).toEqual(['b', 'a', 'nuevo']);
  });
});
