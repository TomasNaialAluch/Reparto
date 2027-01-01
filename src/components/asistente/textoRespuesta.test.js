import { describe, expect, it } from 'vitest';
import { partirRespuesta, textoParaHistorial } from './textoRespuesta';

describe('partirRespuesta', () => {
  it('separa párrafos y viñetas', () => {
    const b = partirRespuesta('Listo, esto entendí:\n- Cliente: Ana\n- Nalga: 10 kg\n\n¿Confirmás?');
    expect(b.map((x) => x.tipo)).toEqual(['parrafo', 'lista', 'parrafo']);
    expect(b[1].items).toEqual(['Cliente: Ana', 'Nalga: 10 kg']);
  });
  it('acepta listas numeradas y con asterisco', () => {
    expect(partirRespuesta('1. uno\n2) dos\n* tres')[0].items).toHaveLength(3);
  });
});

it('no deja ** sueltos', () => {
  const [parrafo, lista] = partirRespuesta('Listo **ya\n- **Cliente:** Ana\n- **Nalga**: 10 kg');
  expect(parrafo.texto).toBe('Listo ya');
  expect(lista.items[0]).toBe('Cliente: Ana');
});

it('el historial lleva qué mostraba la tarjeta y si se confirmó', () => {
  const a = { tipo: 'app', kind: 'boleta_nueva', resumen: 'Boleta nueva para Ana (1 producto)', estado: 'ejecutada', datos: { renglones: [{ producto: 'Pecho', kg: 60, precioKg: 8500 }] } };
  expect(textoParaHistorial({ texto: 'Revisala.', acciones: [a] })).toBe('Revisala.\n[Tarjeta: Boleta nueva para Ana (1 producto); Pecho 60 kg a $ 8500; ya confirmada y guardada]');
  expect(textoParaHistorial({ texto: 'Hola' })).toBe('Hola');
});

it('el historial cuenta los pedidos dictados y las vistas', () => {
  const t = textoParaHistorial({ texto: 'Ahí van.', acciones: [
    { tipo: 'app', kind: 'pedidos_varios', resumen: '2 pedidos', estado: 'pendiente', datos: { pedidos: [{ cliente: 'Ana', renglones: ['5 kg de nalga'] }, { cliente: 'Beto', renglones: ['1 kg de asado', '2 chorizos'] }] } },
    { tipo: 'vista', fecha: '2026-12-30' },
  ] });
  expect(t).toContain('Beto: 1 kg de asado, 2 chorizos; sin confirmar');
  expect(t).toContain('pedidos del 2026-12-30');
});
