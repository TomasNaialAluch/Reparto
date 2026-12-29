import { describe, expect, it } from 'vitest';
import { clasificarRespuesta } from './clasificarRespuesta';

describe('clasificarRespuesta', () => {
  it.each(['hola', 'Hola!!', 'Buenas tardes', 'gracias', 'Muchas gracias!', 'ok', 'dale', '👍', '', '   '])(
    '"%s" es charla', (t) => expect(clasificarRespuesta(t)).toBe('charla')
  );
  it.each(['2 pollos', '5 kg de milanesa', 'pollo\nmilanesa', 'hola quiero pollo', 'dos cajones de huevo', 'mandame 3 bandejas'])(
    '"%s" parece pedido', (t) => expect(clasificarRespuesta(t)).toBe('pedido')
  );
  it('una palabra suelta sin número se deja como charla (una persona puede pasarla igual)', () => {
    expect(clasificarRespuesta('pollo')).toBe('charla');
  });
});
