import { describe, expect, it } from 'vitest';
import { avisoYaEnviada, estaAnulada, motivoNoAnulableBoleta, motivoNoBorrable, motivoNoEditable, motivoNoFacturable as _mnf } from './boletasVenta';

describe('editar, anular y borrar boletas', () => {
  const libre = { id: 'b1', total: 100, createdAt: 1 };
  it('una boleta libre se puede editar, anular y borrar', () => {
    expect(motivoNoEditable(libre)).toBe('');
    expect(motivoNoAnulableBoleta(libre)).toBe('');
    expect(motivoNoBorrable(libre)).toBe('');
  });
  it('una facturada no se edita ni se anula ni se borra', () => {
    const fac = { ...libre, factura: { id: 'f1' } };
    expect(motivoNoEditable(fac)).toMatch(/facturada/);
    expect(motivoNoAnulableBoleta(fac)).toMatch(/factura/);
    expect(motivoNoBorrable(fac)).toMatch(/facturada/);
  });
  it('una anulada no se edita, no se anula de nuevo, no se factura; sí se puede borrar', () => {
    const an = { ...libre, anulada: true };
    expect(estaAnulada(an)).toBe(true);
    expect(motivoNoEditable(an)).toMatch(/anulada/);
    expect(motivoNoAnulableBoleta(an)).toMatch(/anulada/);
    expect(_mnf(an)).toMatch(/anulada/);
    expect(motivoNoBorrable(an)).toBe('');
  });
  it('una fila de Mi Reparto sin documento no se toca', () => {
    expect(motivoNoEditable({ id: 'reparto_1_2', soloMonto: true, total: 5 })).toMatch(/Mi Reparto/);
  });
  it('avisa si ya se envió o se compartió', () => {
    expect(avisoYaEnviada(libre)).toBe('');
    expect(avisoYaEnviada({ envios: [{}] })).toMatch(/envió/);
    expect(avisoYaEnviada({ link: 'x' })).toMatch(/link/);
  });
});
