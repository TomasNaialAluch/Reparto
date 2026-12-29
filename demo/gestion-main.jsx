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

const pantallas = { cheques: <LibroCheques />, deudas: <GestionDeudas />, saldo: <SaldoClientes />, semanal: <GestionSemanal /> };
const clave = location.hash.slice(1) || 'cheques';
createRoot(document.getElementById('root')).render(
  <MemoryRouter><FirebaseProvider><PagosProveedoresProvider>{pantallas[clave]}</PagosProveedoresProvider></FirebaseProvider></MemoryRouter>,
);
