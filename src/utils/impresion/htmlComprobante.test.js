import { describe, expect, it } from 'vitest';
import { datosComprobante } from '../comprobanteNoFiscal';
import { htmlComprobanteImpreso } from './htmlComprobante';

const boleta = (n) => ({ id: 'abc123XYZ789', clienteNombre: 'Carnicería <Don> Julio', fecha: '2026-12-22', total: 1000 * n,
  renglones: Array.from({ length: n }, (_, i) => ({ producto: `Corte ${i + 1}`, kg: 2, precioKg: 500, subtotal: 1000 })) });

describe('htmlComprobanteImpreso', () => {
  it('una hoja con los datos de La Trinidad y sin saldo si no hay', () => {
    const html = htmlComprobanteImpreso(datosComprobante(boleta(6)), { logo: 'logo.png' });
    expect(html.match(/class="hoja"/g)).toHaveLength(1);
    expect(html).toContain('C. José E. Rodó 6341, CABA');
    expect(html).toContain('011 4686-0439');
    expect(html).toContain('+54 9 11 7350-8899');
    expect(html).toContain('size: 210mm 148.5mm');
    expect(html).not.toContain('Saldo anterior');
  });
  it('escapa el texto del cliente', () => {
    expect(htmlComprobanteImpreso(datosComprobante(boleta(1)))).toContain('Carnicería &lt;Don&gt; Julio');
  });
  it('con muchos renglones usa varias hojas y el total completo va en la primera y en la última', () => {
    const html = htmlComprobanteImpreso(datosComprobante(boleta(22)));
    expect(html.match(/class="hoja"/g)).toHaveLength(2);
    expect(html).toContain('Continúa en la hoja 2 de 2');
    expect(html.match(/TOTAL A PAGAR/g)).toHaveLength(2);
  });
  it('muestra el saldo solo si viene', () => {
    const d = datosComprobante(boleta(2), { saldo: { anterior: 100, actual: 2100 } });
    expect(htmlComprobanteImpreso(d)).toContain('Saldo anterior $ 100');
  });
});
