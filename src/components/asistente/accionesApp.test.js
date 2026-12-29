import { describe, expect, it, vi } from 'vitest';
import { ejecutarFactura, ejecutarMercaderia, prepararFactura, totalesFactura, vistaMercaderia } from './accionesApp';

const catalogo = [
  { id: 'k1', nombre: 'Lomo', nombreNormalizado: 'lomo', alias: [] },
  { id: 'k2', nombre: 'Vacío', nombreNormalizado: 'vacio', alias: ['vacio grande'] },
];
const datosMerc = { proveedorId: 'p1', proveedor: 'Frigorífico Sur', fecha: '2026-12-29', remito: '0001', lineas: [{ texto: 'lomo', kg: 12.5 }, { texto: 'Chinchulín', kg: 3 }] };

describe('mercadería', () => {
  it('reconoce lo que está en el catálogo y marca lo que no', () => {
    const v = vistaMercaderia(datosMerc, catalogo);
    expect(v.lineas[0].rec.corte).toBe('Lomo');
    expect(v.lineas[1].reconocido).toBe(false);
    expect(v.sinReconocer).toBe(1);
    expect(v.totalKg).toBe(15.5);
  });

  const deps = (abierta = null) => ({
    buscarPesadaAbierta: vi.fn(async () => abierta),
    crearPesada: vi.fn(async () => 'nueva'),
    armarItem: vi.fn((d) => ({ ...d, id: 'x' })),
    agregarItems: vi.fn(async () => {}),
  });

  it('crea la pesada y agrega los cortes igual que Hoy (el no reconocido queda sin corteId)', async () => {
    const d = deps();
    const r = await ejecutarMercaderia(datosMerc, catalogo, d);
    expect(d.crearPesada).toHaveBeenCalledWith({ fecha: '2026-12-29', proveedor: 'Frigorífico Sur', proveedorId: 'p1', remitoNumero: '0001' });
    const [id, items] = d.agregarItems.mock.calls[0];
    expect(id).toBe('nueva');
    expect(items[0]).toMatchObject({ texto: 'lomo', corteId: 'k1', corte: 'Lomo', kg: 12.5, match: 'exacto' });
    expect(items[1]).toMatchObject({ texto: 'Chinchulín', corteId: null, kg: 3, match: 'nuevo' });
    expect(r.cantidad).toBe(2);
  });

  it('si ya hay una pesada abierta de ese proveedor ese día, suma ahí y no crea otra', async () => {
    const d = deps({ id: 'ya' });
    await ejecutarMercaderia(datosMerc, catalogo, d);
    expect(d.crearPesada).not.toHaveBeenCalled();
    expect(d.agregarItems.mock.calls[0][0]).toBe('ya');
  });

  it('no guarda nada si los kilos o el proveedor no sirven', async () => {
    const d = deps();
    await expect(ejecutarMercaderia({ ...datosMerc, lineas: [{ texto: 'lomo', kg: -1 }] }, catalogo, d)).rejects.toThrow();
    await expect(ejecutarMercaderia({ ...datosMerc, lineas: [{ texto: 'lomo', kg: 99999 }] }, catalogo, d)).rejects.toThrow();
    await expect(ejecutarMercaderia({ ...datosMerc, proveedor: '' }, catalogo, d)).rejects.toThrow();
    expect(d.crearPesada).not.toHaveBeenCalled();
    expect(d.agregarItems).not.toHaveBeenCalled();
  });
});

const cliente = { id: 'c1', nombre: 'Kiosco Ana', fiscal: { tipoDoc: 'CUIT', nroDoc: '20111111112', condicionIVA: 'CONSUMIDOR FINAL' } };
const boleta = (extra = {}) => ({
  id: 'b1', clienteId: 'c1', clienteNombre: 'Kiosco Ana', fecha: '2026-12-28', total: 1000, factura: null,
  renglones: [{ producto: 'Lomo', kg: 2, precioKg: 300 }, { producto: 'Vacío', kg: 1, precioKg: 400 }], ...extra,
});
const datosFac = { boletaIds: ['b1'], clienteId: 'c1', ivaPct: 21 };

describe('factura', () => {
  it('calcula igual que Facturación: precios netos y el IVA se suma encima', () => {
    expect(totalesFactura([{ cantidad: '2', precioUnit: '300' }, { cantidad: '1', precioUnit: '400' }], 21)).toMatchObject({ subtotal: 1000, iva: 210, total: 1210 });
    const p = prepararFactura({ datos: datosFac, boletas: [boleta()], cliente });
    expect(p.problema).toBeUndefined();
    expect(p.tipo).toBe('Factura B');
    expect(p.total).toBeCloseTo(1210);
    expect(p.facturaBase).toMatchObject({ clienteId: 'c1', clienteNombre: 'Kiosco Ana', tipo: 'Factura B', ivaPct: 21 });
    expect(p.facturaBase.items).toHaveLength(2);
  });

  it('sugiere Factura A para responsable inscripto', () => {
    const ri = { ...cliente, fiscal: { tipoDoc: 'CUIT', nroDoc: '20111111112', condicionIVA: 'RESP. INSCRIPTO', domicilioFiscal: 'Calle 1' } };
    expect(prepararFactura({ datos: datosFac, boletas: [boleta()], cliente: ri }).tipo).toBe('Factura A');
  });

  it('no deja facturar si falta el CUIT, ya está facturada, está anulada o es de otro cliente', () => {
    const ri = { id: 'c1', nombre: 'Kiosco Ana', fiscal: { condicionIVA: 'RESP. INSCRIPTO' } };
    expect(prepararFactura({ datos: datosFac, boletas: [boleta()], cliente: ri }).problema).toMatch(/CUIT/);
    expect(prepararFactura({ datos: datosFac, boletas: [boleta({ factura: { id: 'f', numero: 3 } })], cliente }).problema).toMatch(/ya está facturada/);
    expect(prepararFactura({ datos: datosFac, boletas: [boleta({ anulada: true })], cliente }).problema).toMatch(/anulada/);
    expect(prepararFactura({ datos: datosFac, boletas: [boleta({ clienteId: 'otro' })], cliente }).problema).toMatch(/otro cliente/);
    expect(prepararFactura({ datos: { ...datosFac, boletaIds: ['b1', 'b2'] }, boletas: [boleta()], cliente }).problema).toMatch(/ya no existe/);
    expect(prepararFactura({ datos: { ...datosFac, ivaPct: 5 }, boletas: [boleta()], cliente }).problema).toMatch(/IVA/);
    expect(prepararFactura({ datos: datosFac, boletas: [boleta()], cliente: null }).problema).toMatch(/ficha/);
  });

  it('emite con la misma función que la pantalla y se niega si hay un problema', async () => {
    const emitirFactura = vi.fn(async () => ({ id: 'f1', numero: 8 }));
    const p = prepararFactura({ datos: datosFac, boletas: [boleta()], cliente });
    expect(await ejecutarFactura(p, { emitirFactura })).toEqual({ id: 'f1', numero: 8 });
    expect(emitirFactura).toHaveBeenCalledWith({ boletas: p.boletas, facturaBase: p.facturaBase });
    await expect(ejecutarFactura({ problema: 'x' }, { emitirFactura })).rejects.toThrow('x');
    expect(emitirFactura).toHaveBeenCalledTimes(1);
  });
});
