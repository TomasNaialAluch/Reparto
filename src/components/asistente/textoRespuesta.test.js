import { describe, expect, it } from 'vitest';
import { partirRespuesta } from './textoRespuesta';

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
