import { describe, it, expect } from 'vitest';
import { fechaTicket, ticketDePedido, ticketTotales } from './ticketsPedidos';
import { htmlDeTickets } from './htmlTicket';

const ahora = new Date(2026, 11, 21, 9, 5);

describe('tickets de pedidos', () => {
  it('ticket de un pedido: cliente grande, renglones para tildar, sin las notas ⚠ del bot mezcladas', () => {
    const t = ticketDePedido({ cliente: 'Caseros · Av. Siempre Viva', origen: 'whatsapp', renglones: [{ texto: '130 kg carre' }, '12 bondiolas', { texto: '⚠ no entendí "bondi"' }], notas: 'Sin hueso' },
      { fecha: '2026-12-21', numero: 2, de: 5, ahora });
    expect(fechaTicket('2026-12-21')).toBe('lun 21/12');
    expect(t.find((l) => l.tipo === 'grande').texto).toBe('Caseros');
    expect(t.filter((l) => l.tipo === 'item').map((l) => l.texto)).toEqual(['130 kg carre', '12 bondiolas']);
    expect(t.find((l) => l.tipo === 'fila').der).toBe('2 de 5');
    expect(t.some((l) => l.texto === 'REVISAR CON ADMINISTRACIÓN:')).toBe(true);
    expect(t.some((l) => l.texto === 'Nota: Sin hueso')).toBe(true);
  });
  it('ticket de totales: cada corte con su cantidad y el total de kilos', () => {
    const t = ticketTotales('2026-12-21', {
      cortes: [{ corte: 'Carre', cantidades: { kg: 130 }, pedidos: ['a', 'b'] }, { corte: 'Pechito', cantidades: { u: 3, kg: 10 }, pedidos: ['c'] }],
      sinReconocer: [{ texto: 'algo raro' }],
    }, { pedidos: 3, ahora });
    expect(t.filter((l) => l.tipo === 'fila').map((l) => [l.texto, l.der])).toEqual([
      ['lun 21/12', '3 pedidos'], ['Carre', '130 kg'], ['Pechito', '3 u · 10 kg'], ['TOTAL KILOS', '140 kg'],
    ]);
    expect(t.some((l) => l.texto === '- algo raro')).toBe(true);
  });
  it('la página respeta el ancho del papel, corta entre tickets y no deja pasar HTML', () => {
    const h = htmlDeTickets([[{ tipo: 'grande', texto: '<b>x</b>' }], [{ tipo: 'texto', texto: 'y' }]], { ancho: 58 });
    expect(h).toContain('size: 58mm auto');
    expect(h.match(/class="tk"/g)).toHaveLength(2);
    expect(h).toContain('&lt;b&gt;x&lt;/b&gt;');
  });
});
