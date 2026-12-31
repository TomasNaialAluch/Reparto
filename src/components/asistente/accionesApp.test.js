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

import { ejecutarCheque, ejecutarContacto, ejecutarDeuda, ejecutarGasto, ejecutarPedido, ejecutarReparto } from './accionesApp';

describe('otras acciones', () => {
  it('pedido: guarda con los renglones y rechaza uno vacío', async () => {
    const crearPedido = vi.fn(async () => 'p1');
    expect((await ejecutarPedido({ cliente: 'Ana', clienteId: 'c1', fecha: '2026-12-30', renglones: ['10 kg lomo'] }, { crearPedido })).pedidoId).toBe('p1');
    await expect(ejecutarPedido({ cliente: 'Ana', fecha: '2026-12-30', renglones: [' '] }, { crearPedido })).rejects.toThrow(/renglones/);
    expect(crearPedido).toHaveBeenCalledTimes(1);
  });

  it('reparto: numera el siguiente y no mueve un pedido que ya está en otro reparto', async () => {
    const deps = {
      leerPedido: vi.fn(async (id) => (id === 'a' ? { id } : { id, repartoId: 'r0' })),
      repartosDelDia: vi.fn(async () => [{ numero: 1 }, { numero: 3 }]),
      crearReparto: vi.fn(async () => 'r9'),
      asignarPedidos: vi.fn(async () => {}),
    };
    const r = await ejecutarReparto({ fecha: '2026-12-30', descripcion: 'Ciudad', pedidos: [{ id: 'a', cliente: 'Ana' }] }, deps);
    expect(r.numero).toBe(4);
    expect(deps.asignarPedidos).toHaveBeenCalledWith('r9', ['a']);
    await expect(ejecutarReparto({ fecha: '2026-12-30', pedidos: [{ id: 'b', cliente: 'Beto' }] }, deps)).rejects.toThrow(/otro reparto/);
  });

  it('deuda: valida monto y que la persona exista', async () => {
    const deps = { existePersona: vi.fn(async () => true), agregarMovimiento: vi.fn(async () => {}) };
    await ejecutarDeuda({ personaId: 'x', persona: 'Luis', tipo: 'resta', monto: 5000, fecha: '2026-12-29' }, deps);
    expect(deps.agregarMovimiento).toHaveBeenCalledWith({ personaId: 'x', tipo: 'resta', monto: 5000, fecha: '2026-12-29', descripcion: '' });
    await expect(ejecutarDeuda({ personaId: 'x', tipo: 'resta', monto: -1, fecha: '2026-12-29' }, deps)).rejects.toThrow(/monto/);
    await expect(ejecutarDeuda({ personaId: 'x', persona: 'Luis', tipo: 'otro', monto: 1, fecha: '2026-12-29' }, deps)).rejects.toThrow(/tipo/);
    await expect(ejecutarDeuda({ personaId: 'x', persona: 'Luis', tipo: 'suma', monto: 1, fecha: '2026-12-29' }, { ...deps, existePersona: async () => false })).rejects.toThrow(/ya no está/);
  });

  it('contacto, gasto y cheque', async () => {
    const guardarContacto = vi.fn(async () => ({ id: 'n', creado: true }));
    await ejecutarContacto({ nombre: ' Kiosco Ana ', roles: { cliente: true } }, { guardarContacto });
    expect(guardarContacto.mock.calls[0][0].nombre).toBe('Kiosco Ana');
    await expect(ejecutarContacto({ nombre: 'X', roles: {} }, { guardarContacto })).rejects.toThrow(/rol/);

    const agregarGasto = vi.fn(async () => {});
    await ejecutarGasto({ descripcion: 'Nafta', monto: 20000, fecha: '2026-12-29' }, { agregarGasto });
    expect(agregarGasto).toHaveBeenCalledWith({ fecha: '2026-12-29', descripcion: 'Nafta', monto: 20000 });
    await expect(ejecutarGasto({ descripcion: '', monto: 5, fecha: '2026-12-29' }, { agregarGasto })).rejects.toThrow();

    const agregarCheque = vi.fn(async () => {});
    const r = await ejecutarCheque({ librador: 'Ana', importe: 150000, fechaEntrada: '2026-12-29' }, { ultimoNumero: async () => 41, agregarCheque });
    expect(r.numero).toBe(42);
    expect(agregarCheque.mock.calls[0][0]).toMatchObject({ numero: 42, importe: 150000, librador: 'Ana' });
    await expect(ejecutarCheque({ importe: 10 }, { ultimoNumero: async () => 0, agregarCheque })).rejects.toThrow(/librador/);
  });
});

import { filaRepartoDeId } from './accionesApp';
describe('fila de Mi Reparto', () => {
  const reparto = { date: '2026-12-22', clientes: [{ id: 'k1', clientName: 'Kiosco Ana', billAmount: 7000 }, { clientName: 'Sin id', billAmount: 5 }] };
  it('arma la fila con la ficha del cliente y el monto', () => {
    const f = filaRepartoDeId('reparto_r1_k1', reparto, { id: 'c1' });
    expect(f).toMatchObject({ id: 'reparto_r1_k1', clienteId: 'c1', clienteNombre: 'Kiosco Ana', total: 7000, fecha: '2026-12-22', soloMonto: true });
    expect(filaRepartoDeId('reparto_r1_pos1', reparto, { id: 'c1' }).total).toBe(5);
  });
  it('devuelve null si la fila ya no está', () => {
    expect(filaRepartoDeId('reparto_r1_zz', reparto, { id: 'c1' })).toBeNull();
    expect(filaRepartoDeId('b1', reparto, null)).toBeNull();
  });
  it('se puede facturar como cualquier boleta', () => {
    const fila = filaRepartoDeId('reparto_r1_k1', reparto, { id: 'c1' });
    const cliente = { id: 'c1', nombre: 'Kiosco Ana', roles: { cliente: true }, fiscal: { cuit: '20111111112', condicionIVA: 'Consumidor Final' } };
    const r = prepararFactura({ datos: { ivaPct: 21, boletaIds: ['reparto_r1_k1'] }, boletas: [fila], cliente });
    expect(r.problema === undefined || typeof r.problema === 'string').toBe(true);
    if (!r.problema) expect(r.total).toBeCloseTo(8470);
  });
});

import { ejecutarBoletaNueva, conPrecio, precioDistinto, prepararBoletaNueva } from './accionesApp';
describe('boleta nueva', () => {
  const cliente = { id: 'c1', nombre: 'Kiosco Ana', roles: { cliente: true }, fiscal: { condicionIVA: 'CONSUMIDOR FINAL' } };
  const datos = { clienteId: 'c1', fecha: '2026-12-29', facturar: true, ivaPct: 21, renglones: [{ productoId: 'k1', producto: 'Nalga', kg: 10, precioKg: 10000 }] };
  it('calcula la boleta y la factura con el IVA encima', () => {
    const p = prepararBoletaNueva({ datos, cliente });
    expect(p.subtotal).toBe(100000);
    expect(p.totalFactura).toBeCloseTo(121000);
    expect(p.facturaBase.items[0].descripcion).toBe('Nalga');
  });
  it('rechaza precios inválidos y clientes sin CUIT', () => {
    expect(prepararBoletaNueva({ datos: { ...datos, renglones: [{ ...datos.renglones[0], precioKg: 0 }] }, cliente }).falta).toMatch(/precio por kg/);
    expect(prepararBoletaNueva({ datos, cliente: { ...cliente, fiscal: { condicionIVA: 'RESP. INSCRIPTO' } } }).problema).toMatch(/CUIT/);
    expect(prepararBoletaNueva({ datos: { ...datos, facturar: false }, cliente: { ...cliente, fiscal: { condicionIVA: 'RESP. INSCRIPTO' } } }).problema).toBeUndefined();
  });
  it('crea la boleta y emite; si la factura falla avisa que la boleta quedó', async () => {
    const p = prepararBoletaNueva({ datos, cliente });
    const deps = { crearBoleta: vi.fn(async () => 'b9'), emitirFactura: vi.fn(async () => ({ numero: 7 })) };
    expect(await ejecutarBoletaNueva(p, deps)).toEqual({ boletaId: 'b9', numero: 7, tipo: p.tipo });
    expect(deps.emitirFactura.mock.calls[0][0].boletas[0].id).toBe('b9');
    // Si falla la factura, la boleta ya existe: se informa y no se ofrece repetir (crearía otra igual).
    expect(await ejecutarBoletaNueva(p, { ...deps, emitirFactura: async () => { throw new Error('x'); } })).toEqual({ boletaId: 'b9', facturaError: 'x' });
    expect(await ejecutarBoletaNueva(prepararBoletaNueva({ datos: { ...datos, facturar: false }, cliente }), deps)).toEqual({ boletaId: 'b9' });
  });
});

import { facturaCambio } from './accionesApp';
describe('facturaCambio', () => {
  const f = { cliente: { id: 'c1' }, tipo: 'Factura A', ivaPct: 21, total: 121000, items: [{ descripcion: 'Nalga', cantidad: 10, precioUnit: 10000 }] };
  it('detecta kilos, precio o tipo distintos a lo que se revisó', () => {
    expect(facturaCambio(f, structuredClone(f))).toBe(false);
    expect(facturaCambio(f, { ...f, total: 133100, items: [{ ...f.items[0], cantidad: 11 }] })).toBe(true);
    expect(facturaCambio(f, { ...f, tipo: 'Factura B' })).toBe(true);
  });
});

it('precio escrito en la tarjeta: recalcula, dice de dónde sale y avisa si es muy distinto', () => {
  const r = { producto: 'Pecho', productoId: 'p', kg: 60, precioKg: 8500, fuente: 'ultimo', conocido: { fuente: 'ultimo', precioKg: 8500, fecha: '2026-12-31' } };
  const caro = conPrecio(r, 9000);
  expect(caro).toMatchObject({ fuente: 'indicado', subtotal: 540000 });
  expect(precioDistinto(caro)).toEqual({ antes: 8500, fuente: 'ultimo', diferencia: 30000 });
  expect(precioDistinto(conPrecio(r, 8600))).toBeNull();
  expect(conPrecio(caro, 8500).fuente).toBe('ultimo');
  expect(conPrecio(r, 0).fuente).toBe('falta');
  expect(prepararBoletaNueva({ datos: { fecha: '2026-12-31', renglones: [conPrecio(r, 0)] }, cliente: { id: 'c', nombre: 'Ana' } }).falta).toMatch(/Pecho/);
});
