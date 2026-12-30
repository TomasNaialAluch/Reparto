// Demo de operarios y choferes con datos de mentira (no toca la base real). Abrir operarios.html?pantalla=operario|chofer|entregas
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../src/styles-rediseno.css';
import { FirebaseContext } from '../src/contexts/FirebaseContext.jsx';
import { sembrar } from './firebase-demo.js';
import Operario from '../src/pages/Operario.jsx';
import Chofer from '../src/pages/Chofer.jsx';
import Entregas from '../src/pages/Entregas.jsx';
import { AvisosContext } from '../src/contexts/avisosContext';

const d = new Date();
const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const NOMBRES = ['Carnicería Don Julio', 'Restaurante El Parral', 'Lo de Marta', 'Almacén Sur', 'Pizzería Roma', 'Rotisería La Esquina', 'Parrilla Los Amigos', 'Supermercado Norte', 'Carnicería El Gaucho', 'Hotel Plaza', 'Comedor Escolar 12', 'Almacén Don Pepe'];
const CORTES = ['Nalga', 'Peceto', 'Bola de lomo', 'Asado', 'Vacío', 'Cuadril', 'Bondiola'];
const calles = ['Av. Rivadavia 4521', 'Boedo 880', 'Av. Directorio 1200', 'Medrano 455', 'Cabildo 2310', 'Honduras 4900'];

sembrar('cortes', CORTES.map((nombre, i) => ({ id: { Nalga: 'p1', Peceto: 'p2', 'Bola de lomo': 'p3', Asado: 'p4' }[nombre] || `c${i}`, nombre, nombreNormalizado: nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), activo: true, base: true, orden: i })));
sembrar('pedidos_repartos', [{ id: 'rep1', fecha: hoy, numero: 1, descripcion: 'Zona oeste', listaMiRepartoId: 'lista1' }]);
sembrar('pedidos', NOMBRES.map((nombre, i) => {
  const renglones = [[`${20 + i} kg ${CORTES[i % 7]}`, i % 3 === 0 ? '' : String(20 + i)], [`${10 + i} kg ${CORTES[(i + 2) % 7]}`, i % 4 === 0 ? '' : String(10 + i)]];
  const base = {
    id: `p${i + 1}`, fecha: hoy, cliente: nombre, clienteId: `k${i}`, repartoId: i < 8 ? 'rep1' : null, estado: 'pendiente', origen: 'whatsapp', notas: '',
    creada: `${hoy}T08:${String(i).padStart(2, '0')}:00`,
    renglones: renglones.map(([texto, kg], j) => ({ id: `p${i + 1}_${j}`, texto, kg, hecha: !!kg })),
  };
  if (i < 8) { base.boletaId = `b${i}`; base.boletaTotal = 120000 + i * 15500; }
  if (i === 0) { base.entrega = { estado: 'entregado', hora: `${hoy}T10:05:00Z`, por: 'chofer@demo' }; base.cobros = [{ id: 'x1', monto: 120000, medio: 'efectivo', hora: `${hoy}T10:06:00Z`, por: 'chofer@demo' }]; }
  if (i === 1) { base.entrega = { estado: 'entregado', hora: `${hoy}T10:40:00Z`, por: 'chofer@demo' }; base.cobros = [{ id: 'x2', monto: 60000, medio: 'transferencia', hora: `${hoy}T10:41:00Z`, por: 'chofer@demo' }]; }
  if (i === 2) { base.entrega = { estado: 'entregado', hora: `${hoy}T11:10:00Z`, por: 'chofer@demo' }; }
  if (i === 3) { base.entrega = { estado: 'no-entregado', hora: `${hoy}T11:30:00Z`, por: 'chofer@demo' }; }
  return base;
}));
for (let dia = 0; dia < 7; dia += 1) {
  sembrar('pedidos_recorridos', [{ id: `semana-${dia}`, dia, paradas: NOMBRES.slice(0, 8).map((n, i) => ({ id: `k${i}`, tipo: 'cliente', nombre: n, detalle: `${calles[i % 6]}, CABA`, lat: -34.62 + i * 0.004, lng: -58.45 + i * 0.003 })) }]);
}
sembrar('chofer_ubicaciones', [{ id: 'rep1', repartoId: 'rep1', fecha: hoy, chofer: 'chofer@demo', nombre: 'Marcelo (chofer)', lat: -34.6045, lng: -58.4388, precision: 12, activo: true, ts: Date.now() - 90 * 1000 }]);
sembrar('repartos', [{ id: 'lista1', date: hoy, repartoPedidosId: 'rep1', clientes: NOMBRES.slice(0, 8).map((n, i) => ({ id: `p${i + 1}`, pedidoId: `p${i + 1}`, clientName: n, billAmount: 120000 + i * 15500, paymentStatus: 'pending', paymentAmount: 0 })) }]);
sembrar('stock_real', [
  { id: 'nalga', corte: 'Nalga', kg: 412.5, fecha: '2026-12-29', por: 'op@demo', nombre: 'Luis' },
  { id: 'asado', corte: 'Asado', kg: 880, fecha: hoy, por: 'op@demo', nombre: 'Luis' },
  { id: 'peceto', corte: 'Peceto', kg: 95.2, fecha: '2026-12-28', por: 'op@demo', nombre: 'Luis' },
]);

const pantalla = new URLSearchParams(window.location.search).get('pantalla') || 'operario';
const Pagina = { operario: Operario, chofer: Chofer, entregas: Entregas }[pantalla];
const valor = { user: { email: 'chofer@demo' }, acceso: { esGerente: false, permisos: ['chofer'], nombre: 'Marcelo', listo: true } };

createRoot(document.getElementById('root')).render(
  <FirebaseContext.Provider value={valor}>
    <MemoryRouter>
      <AvisosContext.Provider value={{ avisos: [] }}><Pagina /></AvisosContext.Provider>
    </MemoryRouter>
  </FirebaseContext.Provider>
);
