import { describe, it, expect } from 'vitest';
import { actividadDeClientes, buscarClientes, buscarProductos, contarCoincidencias } from './buscarClientes';

const clientes = [
  { id: 'a', nombre: 'Caseros', fiscal: { nroDoc: '30712345678' }, contacto: { telefono: '11 5555-1234' } },
  { id: 'b', nombre: 'Casa Sergio' },
  { id: 'c', nombre: 'Carnicería Castro' },
  { id: 'd', nombre: 'Lo de Casilda' },
  { id: 'e', nombre: 'José Pérez', alias: ['Pepe'] },
];
const actividad = actividadDeClientes([
  { clienteId: 'b', fecha: '2026-12-10' }, { clienteId: 'b', fecha: '2026-12-15' },
  { clienteId: 'a', fecha: '2026-12-20' }, { clienteNombre: 'sin ficha', fecha: '2026-12-20' },
]);

describe('buscador de clientes', () => {
  it('cuenta las compras y la última fecha por cliente', () => {
    expect(actividad).toEqual({ b: { ultima: '2026-12-15', cantidad: 2 }, a: { ultima: '2026-12-20', cantidad: 1 } });
  });
  it('sin texto muestra los que más compran', () => {
    expect(buscarClientes(clientes, '', actividad).map((c) => c.id)).toEqual(['b', 'a']);
  });
  it('primero los que empiezan con lo escrito, después los que lo tienen en otra palabra', () => {
    expect(buscarClientes(clientes, 'cas', actividad).map((c) => c.id)).toEqual(['b', 'a', 'c', 'd']);
  });
  it('sin tildes, por alias, por CUIT y por teléfono', () => {
    expect(buscarClientes(clientes, 'jose').map((c) => c.id)).toEqual(['e']);
    expect(buscarClientes(clientes, 'pepe').map((c) => c.id)).toEqual(['e']);
    expect(buscarClientes(clientes, '30-7123').map((c) => c.id)).toEqual(['a']);
    expect(buscarClientes(clientes, '5555').map((c) => c.id)).toEqual(['a']);
    expect(buscarClientes(clientes, 'zzz')).toEqual([]);
  });
  it('devuelve pocos resultados aunque haya miles de fichas', () => {
    const muchos = Array.from({ length: 3000 }, (_, i) => ({ id: `x${i}`, nombre: `Cliente ${i}` }));
    expect(buscarClientes(muchos, 'cliente')).toHaveLength(8);
    expect(contarCoincidencias(muchos, 'cliente 1')).toBe(1111);
  });
  it('busca productos por descripción', () => {
    const productos = [{ id: '1', descripcion: 'Bondiola' }, { id: '2', descripcion: 'Carre' }, { id: '3', descripcion: 'Bondiola congelada' }];
    expect(buscarProductos(productos, 'bondi').map((p) => p.id)).toEqual(['1', '3']);
    expect(buscarProductos(productos, '').map((p) => p.id)).toEqual(['1', '3', '2']);
  });
});

describe('buscarClientes por etiqueta', () => {
  it('encuentra a todos los clientes con la etiqueta, aunque el nombre no la tenga', async () => {
    const { buscarClientes } = await import('./buscarClientes');
    const cs = [
      { id: '1', nombre: 'Lo de Tito', etiquetas: ['Saavedra'] },
      { id: '2', nombre: 'Carnes Ana', etiquetas: ['saavedra', 'Carnicería'] },
      { id: '3', nombre: 'Otro' },
    ];
    expect(buscarClientes(cs, 'saavedra').map((c) => c.id).sort()).toEqual(['1', '2']);
  });
});
