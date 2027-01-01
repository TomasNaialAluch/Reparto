// El vendedor y el canal se copian solos en cada boleta, se haga desde donde se haga.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/auth', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/firestore', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/functions', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/storage', () => import('../../demo/firebase-demo.js'));
vi.hoisted(() => { globalThis.window ||= { location: { hostname: 'prueba' } }; });

const { sembrar } = await import('../../demo/firebase-demo.js');
const boletas = await import('./boletas');
const { asignarPedidosAReparto } = await import('./pedidos');
const { crearVendedor, leerVendedores, ponerVendedor, quitarVendedor } = await import('./vendedores');
const { leerUno } = await import('./lecturas');
const { nuevaBoleta } = await import('../utils/boletasVenta');

const sol = { id: 'c1', nombre: 'Sol', roles: { cliente: true }, vendedorId: 'vt', activo: true };
const luna = { id: 'c2', nombre: 'Luna', roles: { cliente: true }, vendedorId: 'trinidad', canal: 'local', activo: true };
const cf = { id: 'cf', nombre: 'Consumidor final', roles: { cliente: true }, activo: true };
const renglones = [{ producto: 'Nalga', productoId: 'n', kg: 2, precioKg: 100 }];
const datos = (cliente) => nuevaBoleta({ cliente: { id: cliente.id, nombre: cliente.nombre }, fecha: '2027-01-02', renglones });
const B = (id) => leerUno('boletas_venta', id);

beforeEach(() => {
  sembrar('contactos', [sol, luna, cf]);
  sembrar('pedidos', [{ id: 'p1', clienteId: 'c2', cliente: 'Luna', renglones: [] }, { id: 'p2', clienteId: 'c2', cliente: 'Luna', renglones: [], repartoId: 'g1' }]);
});

describe('vendedor y canal en las boletas', () => {
  it('se copian de la ficha y la boleta queda igual en lo demás', async () => {
    const b = await B(await boletas.crearBoletaDeVenta(datos(sol)));
    expect(b).toMatchObject({ ...datos(sol), vendedorId: 'vt', canal: 'reparto' });
    expect(await B(await boletas.crearBoletaDeVenta(datos(cf)))).toMatchObject({ vendedorId: null, canal: 'local' });
  });
  it('si el cliente cambia de vendedor, lo ya vendido no se mueve', async () => {
    const id = await boletas.crearBoletaDeVenta(datos(sol));
    await ponerVendedor(['c1'], 'trinidad');
    expect((await B(id)).vendedorId).toBe('vt');
    expect((await B(await boletas.crearBoletaDeVenta(datos(sol)))).vendedorId).toBe('trinidad');
  });
  it('un pedido que va en un reparto es Reparto, se asigne antes o después de la boleta', async () => {
    const antes = await boletas.boletaDePedido({ pedido: { id: 'p2', fecha: '2027-01-02' }, cliente: luna, renglones });
    expect((await B(antes.boletaId)).canal).toBe('reparto');
    const { boletaId } = await boletas.boletaDePedido({ pedido: { id: 'p1', fecha: '2027-01-02' }, cliente: luna, renglones });
    expect((await B(boletaId)).canal).toBe('local');
    await asignarPedidosAReparto(['p1'], 'g1');
    expect((await B(boletaId)).canal).toBe('reparto');
    await asignarPedidosAReparto(['p1'], null);
    expect((await B(boletaId)).canal).toBe('local');
  });
  it('editar y pasarla a otro cliente la pasa a su vendedor; sin cambiar de cliente no toca nada', async () => {
    const id = await boletas.crearBoletaDeVenta(datos(sol));
    await ponerVendedor(['c1'], 'trinidad');
    await boletas.editarBoleta(id, datos(sol));
    expect(await B(id)).toMatchObject({ vendedorId: 'vt', canal: 'reparto' });
    await boletas.editarBoleta(id, datos(luna));
    expect(await B(id)).toMatchObject({ vendedorId: 'trinidad', canal: 'local', clienteNombre: 'Luna' });
  });
  it('lo corregido a mano se respeta', async () => {
    const { boletaId } = await boletas.boletaDePedido({ pedido: { id: 'p1', fecha: '2027-01-02' }, cliente: luna, renglones });
    await boletas.corregirVenta(boletaId, { canal: 'local', vendedorId: 'vt' });
    await asignarPedidosAReparto(['p1'], 'g1');
    await boletas.editarBoleta(boletaId, datos(sol));
    expect(await B(boletaId)).toMatchObject({ vendedorId: 'vt', canal: 'local', total: 200 });
  });
  it('una fila de Mi Reparto que se factura o recibe kilos queda como Reparto', async () => {
    await boletas.cargarKilos('reparto_l1_1', { ...datos(luna), origen: 'reparto', repartoId: 'l1', itemRepartoId: '1' });
    expect(await B('reparto_l1_1')).toMatchObject({ vendedorId: 'trinidad', canal: 'reparto' });
    const fila = { id: 'reparto_l1_2', origen: 'reparto', repartoId: 'l1', clienteId: 'c1', clienteNombre: 'Sol', fecha: '2027-01-02', renglones: [], total: 50, factura: null, soloMonto: true };
    await boletas.emitirFacturaBoletas({ boletas: [fila], facturaBase: { tipo: 'B', fecha: '2027-01-02', clienteNombre: 'Sol', total: 50 } });
    expect(await B('reparto_l1_2')).toMatchObject({ vendedorId: 'vt', canal: 'reparto', total: 50 });
  });
});

it('un vendedor con clientes no se quita; sin clientes sí, y sus ventas lo siguen nombrando', async () => {
  const id = await crearVendedor({ nombre: 'Ana' });
  await expect(crearVendedor({ nombre: 'ana' })).rejects.toThrow('Ya hay');
  await ponerVendedor(['c1'], id);
  await expect(quitarVendedor(id)).rejects.toThrow('1 cliente');
  await ponerVendedor(['c1'], null);
  await quitarVendedor(id);
  expect((await leerVendedores()).find((v) => v.id === id)).toMatchObject({ nombre: 'Ana', quitado: true });
});
