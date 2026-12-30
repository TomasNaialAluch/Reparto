// Asistente para el celular (/celu) con datos de mentira: `npm run demo` y abrir /asistente-celu.html
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import PantallaCelu from '../src/components/asistente/celu/PantallaCelu.jsx';
import { sembrar } from './firebase-demo.js';

const hoy = new Date().toISOString().slice(0, 10);
if (!location.search.includes('seguir')) localStorage.removeItem('mireparto_asistente_celu_v1');
sembrar('contactos', [{ id: 'k1', nombre: 'Carnicería Don Julio', nombreNormalizado: 'carniceria don julio', roles: { cliente: true }, activo: true,
  contacto: { telefono: '11 5555-1234', telefonosExtra: [] }, fiscal: { tipoDoc: 'CUIT', nroDoc: '30712345671', condicionIVA: 'RESP. INSCRIPTO', domicilioFiscal: 'Av. Rivadavia 4521, Caballito', email: 'donjulio@ejemplo.com' } }]);

sembrar('boletas_venta', [{ id: 'b1', clienteId: 'k1', clienteNombre: 'Carnicería Don Julio', fecha: hoy, origen: 'facturacion', renglones: [{ producto: 'Nalga', productoId: 'p1', kg: 10, precioKg: 10500, subtotal: 105000 }], subtotal: 105000, total: 105000, factura: null }]);

// El chat de La Trinidad, de mentira. Con ?sincuenta el cliente todavía no se registró.
let enviado = null;
window.__llamadas = [];
window.__demoFunciones = { comprobanteAlChat: async (d) => {
  window.__llamadas.push(d);
  if (window.__fallo) throw window.__fallo;
  if (!d.enviar) return { cuentas: location.search.includes('sincuenta') ? [] : [{ nombre: 'Julio Pérez', local: 'Carnicería Don Julio' }], enviado, whatsapp: location.search.includes('sincuenta') ? { numero: '5491155551234', texto: 'Hola, creá tu cuenta' } : null };
  enviado = new Date().toISOString();
  return { ok: true, cuentas: 1, whatsapp: { numero: '5491155551234', texto: 'Te dejé el comprobante en el chat' } };
} };

// Respuestas de mentira: "sin facturar" arma la factura de la boleta b1; "factura" arma boleta y factura; lo demás, solo boleta.
let n = 0;
const chat = async ({ mensajes }) => {
  await new Promise((r) => setTimeout(r, 300));
  const t = mensajes.at(-1).texto.toLowerCase(); n += 1;
  if (t.includes('pedidos')) return { texto: 'Para mañana hay 2 pedidos:\n- Lo de Marta: 20 kg de asado\n- Don Julio: 30 kg de nalga\n\n¿Querés armar el reparto?', acciones: [] };
  if (t.includes('algo nuevo')) return { texto: 'Te dejé la tarjeta.', acciones: [{ id: `x${n}`, tipo: 'app', kind: 'no_existe', resumen: 'Algo que esta página no conoce', datos: {} }] };
  if (t.includes('sin facturar')) return { texto: 'Te dejé la factura de esa boleta para que la revises.', acciones: [{ id: `f${n}`, tipo: 'app', kind: 'factura', resumen: 'Facturar a Carnicería Don Julio (1 boleta, IVA 10,5%)', datos: { boletaIds: ['b1'], clienteId: 'k1', clienteNombre: 'Carnicería Don Julio', ivaPct: 10.5, total: 105000 } }] };
  const facturar = t.includes('factur');
  return { texto: 'Te dejé la tarjeta con lo que entendí. Revisala y, si está bien, confirmala.', acciones: [{ id: `a${n}`, tipo: 'app', kind: 'boleta_nueva', resumen: `${facturar ? 'Boleta y factura nuevas' : 'Boleta nueva'} para Carnicería Don Julio (2 productos)`, datos: { clienteId: 'k1', cliente: 'Carnicería Don Julio', fecha: hoy, facturar, ivaPct: facturar ? 10.5 : undefined, renglones: [
    { productoId: 'p1', producto: 'Nalga', kg: 30, precioKg: 10500, fuente: 'ficha', subtotal: 315000 },
    { productoId: 'p2', producto: 'Peceto', kg: 12, precioKg: 13500, fuente: 'indicado', subtotal: 162000 }] } }] };
};

createRoot(document.getElementById('root')).render(<PantallaCelu chat={chat} alSalir={() => {}} />);
