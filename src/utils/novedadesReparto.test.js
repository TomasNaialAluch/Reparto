import { describe, expect, it } from 'vitest';
import { novedadesDeReparto } from './novedadesReparto';

const h = (n) => `2027-01-02T1${n}:00:00.000Z`;
const p = (id, mas) => ({ id, repartoId: 'r', cliente: `${id} · 11`, boletaTotal: 1000, ...mas });

describe('novedades del reparto', () => {
  it('una línea por cliente, lo más nuevo primero', () => {
    const r = novedadesDeReparto([
      p('Ana', { visita: { llego: h(0), descargo: h(1) }, entrega: { estado: 'entregado', hora: h(2) }, cobros: [{ id: 'a', monto: 400, medio: 'efectivo', hora: h(3) }] }),
      p('Beto', { visita: { cerca: h(4), llego: h(5) } }),
      p('Caro', { entrega: { estado: 'no-entregado', hora: h(1) } }),
      p('Dani', {}),
      p('Eva', { repartoId: null, visita: { llego: h(6) } }),
    ]);
    expect(r.map((x) => [x.cliente, x.texto, x.tipo])).toEqual([['Beto', 'Llegó', 'camino'], ['Ana', 'Entregado', 'falta'], ['Caro', 'No se pudo entregar', 'falta']]);
    expect(r[1].detalle).toMatch(/Pagó .*400.*efectivo.*a cobrar.*600/);
  });
  it('si volvió a "todavía no pasé", sigue valiendo lo último de la visita', () => {
    expect(novedadesDeReparto([p('Ana', { visita: { cerca: h(1) }, entrega: { estado: 'por-entregar', hora: h(2) } })])[0].texto).toBe('Está llegando');
    expect(novedadesDeReparto([p('Ana', { entrega: { estado: 'entregado', hora: h(2) } })])[0].detalle).toMatch(/No pagó/);
  });
});
