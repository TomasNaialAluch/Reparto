// Asistente para el celular (/celu) con datos de mentira: `npm run demo` y abrir /asistente-celu.html
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import PantallaCelu from '../src/components/asistente/celu/PantallaCelu.jsx';
import { sembrar } from './firebase-demo.js';

const hoy = new Date().toISOString().slice(0, 10);
localStorage.removeItem('mireparto_asistente_celu_v1');
sembrar('contactos', [{ id: 'k1', nombre: 'Carnicería Don Julio', nombreNormalizado: 'carniceria don julio', roles: { cliente: true }, activo: true,
  contacto: { telefono: '11 5555-1234', telefonosExtra: [] }, fiscal: { tipoDoc: 'CUIT', nroDoc: '30712345678', condicionIVA: 'RESP. INSCRIPTO', domicilioFiscal: 'Av. Rivadavia 4521, Caballito', email: 'donjulio@ejemplo.com' } }]);

// Respuestas de mentira del asistente, en orden. La segunda confirma una boleta y se ve "¿Qué hacemos con el comprobante?".
const GUION = [
  { texto: 'Entendí esto para la boleta:\n- Cliente: Carnicería Don Julio\n- Nalga: 30 kg a $ 10.500\n- Peceto: 12 kg a $ 13.500 (precio que me dijiste)\n\n¿Querés cambiar algún precio o kilo antes de confirmar?',
    acciones: [{ id: 'a2c', tipo: 'app', kind: 'boleta_nueva', resumen: 'Boleta nueva para Carnicería Don Julio (2 productos)', datos: { clienteId: 'k1', cliente: 'Carnicería Don Julio', fecha: hoy, facturar: false, renglones: [
      { productoId: 'p1', producto: 'Nalga', kg: 30, precioKg: 10500, fuente: 'ficha', subtotal: 315000 },
      { productoId: 'p2', producto: 'Peceto', kg: 12, precioKg: 13500, fuente: 'indicado', subtotal: 162000 }] } }] },
  { texto: 'Listo, no entendí qué más hacer. ¿Querés que arme otra boleta?', acciones: [] },
];
let paso = 0;
const chat = async () => { await new Promise((r) => setTimeout(r, 400)); return GUION[Math.min(paso++, GUION.length - 1)]; };

createRoot(document.getElementById('root')).render(<PantallaCelu chat={chat} alSalir={() => {}} />);
