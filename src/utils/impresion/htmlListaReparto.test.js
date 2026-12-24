import { expect, it } from 'vitest';
import { htmlListaReparto } from './htmlListaReparto';

it('arma la lista con una fila por cliente y el total', () => {
  const h = htmlListaReparto({ titulo: 'Reparto 1', fecha: '24/12', clientes: [{ clientName: 'Don <Julio>', billAmount: 1000 }, { clientName: 'Marta', billAmount: 500, address: 'Calle 1' }] });
  expect(h).toContain('Don &lt;Julio&gt;');
  expect(h).toContain('Calle 1');
  expect(h).toContain('Total a cobrar: $ 1.500');
});
