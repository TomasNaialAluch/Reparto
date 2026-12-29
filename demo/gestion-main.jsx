// Prueba de Deudas, Cheques, Saldo de proveedores y Gestión Semanal con datos de mentira. Se abre en /gestion.html#cheques|deudas|saldo|semanal
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../src/index.css';
import { sembrar } from './firebase-demo.js';
import { FirebaseProvider } from '../src/contexts/FirebaseContext';
import { PagosProveedoresProvider } from '../src/contexts/PagosProveedoresContext';
import LibroCheques from '../src/pages/LibroCheques.jsx';
import GestionDeudas from '../src/pages/GestionDeudas.jsx';
import SaldoClientes from '../src/pages/SaldoClientes.jsx';
import GestionSemanal from '../src/pages/GestionSemanal.jsx';

const NOMBRES = ['Carnicería Don Julio', 'Restaurante El Parral', 'Lo de Marta', 'Almacén Sur', 'Pizzería Roma', 'Rotisería La Esquina', 'Parrilla Los Amigos', 'Hotel Plaza', 'Comedor Escolar 12', 'Almacén Don Pepe'];
const BANCOS = ['Galicia', 'Santander', 'Nación', 'Provincia', 'BBVA'];
const dia = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

sembrar('libroCheques', Array.from({ length: 240 }, (_, i) => ({
  id: `c${i}`, numero: i + 1, numeroInterno: String(i + 1), fechaEntrada: dia(-(240 - i)), librador: NOMBRES[i % 10], banco: BANCOS[i % 5],
  nroCheque: String(10000 + i * 7), fechaCheque: dia(((i * 13) % 90) - 20), importe: 150000 + ((i * 7919) % 900000), fechaSalida: i % 4 ? '' : dia(-3), endosadoA: i % 4 ? '' : NOMBRES[(i + 3) % 10],
})));
sembrar('deudaPersonas', Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, nombre: `${NOMBRES[i % 10]} ${i}`, createdAt: dia(-i) })));
sembrar('deudaMovimientos', Array.from({ length: 400 }, (_, i) => ({
  id: `m${i}`, personaId: `p${i % 40}`, tipo: i % 3 === 0 ? 'resta' : 'suma', monto: 20000 + ((i * 4231) % 180000), fecha: dia(-(400 - i)), descripcion: i % 2 ? 'Mercadería' : 'Pago parcial',
})));
const hoy = dia(0);
sembrar('clientBalances', Array.from({ length: 27 }, (_, i) => ({
  id: `b${i}`, clientName: `${NOMBRES[i % 10]}`, date: dia(-(i % 5)), boletas: [{ date: hoy, amount: 300000 + i * 1000 }], ventas: [], plataFavor: [], efectivo: [], cheques: [], transferencias: [],
  finalBalance: -(300000 + i * 1000), totalBoletas: 300000 + i * 1000, totalIngresos: 0,
})));

const cortes = (n) => [{ id: 'k1', nombre: 'Nalga', kg: 120 + n, precioKg: 8400 }, { id: 'k2', nombre: 'Peceto', kg: 60 + n, precioKg: 10300 }, { id: 'k3', nombre: 'Asado', kg: 90, precioKg: 7200 }];
sembrar('gestion_semanal', [{
  id: 's1', userId: 'shared', cerrada: false, fechaInicio: dia(-4) + 'T10:00:00.000Z',
  mercaderia: ['Lunes', 'Martes', 'Miércoles'].map((d, i) => ({ id: `me${i}`, dia: d, proveedor: ['Frigorífico Norte', 'Frigorífico Sur', 'Don Aníbal'][i], proveedorId: `pv${i}`, cortes: cortes(i), costoTotal: 2400000 + i * 150000, timestamp: new Date().toISOString() })),
  embutidos: ['Lunes', 'Jueves'].map((d, i) => ({ id: `em${i}`, dia: d, embutidos: [{ nombre: 'Chorizo', kg: 40 + i, precioKg: 5200 }, { nombre: 'Morcilla', kg: 20, precioKg: 4300 }], proveedor: 'Fiambres Roma', timestamp: new Date().toISOString() })),
  empleados: [{ nombre: 'Marcos', sueldoSemanal: 180000, diasTrabajados: ['Lunes','Martes','Miércoles','Jueves','Viernes'] }, { nombre: 'Lucía', sueldoSemanal: 160000, diasTrabajados: ['Lunes','Martes','Jueves','Viernes'] }],
  adelantos: [{ id: 'ad1', empleado: 'Marcos', monto: 30000, descripcion: 'Adelanto', fecha: dia(-2) }],
  gastos: [{ descripcion: 'Nafta reparto', monto: 45000, fecha: dia(-1), timestamp: new Date().toISOString() }, { descripcion: 'Bolsas', monto: 12000, fecha: dia(-2), timestamp: new Date().toISOString() }],
  clientesCuenta: [{ nombre: 'Carnicería Don Julio', boletas: [{ monto: 320000, dia: 'Lunes', timestamp: new Date().toISOString() }, { monto: 180000, dia: 'Martes', timestamp: new Date().toISOString() }] }],
  pagosProveedores: [],
}]);

const pantallas = { cheques: <LibroCheques />, deudas: <GestionDeudas />, saldo: <SaldoClientes />, semanal: <GestionSemanal /> };
const clave = location.hash.slice(1) || 'cheques';
createRoot(document.getElementById('root')).render(
  <MemoryRouter><FirebaseProvider><PagosProveedoresProvider>{pantallas[clave]}</PagosProveedoresProvider></FirebaseProvider></MemoryRouter>,
);
