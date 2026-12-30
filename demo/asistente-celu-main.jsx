// Asistente para el celular (/celu) con datos de mentira: `npm run demo` y abrir /asistente-celu.html
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import PantallaCelu from '../src/components/asistente/celu/PantallaCelu.jsx';
import { sembrar } from './firebase-demo.js';
import { ACCIONES } from '../src/utils/arbolApp.js';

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

// Datos de mentira para cualquier acción del mapa, según lo que pide cada una. Largos a propósito, para ver si entran.
const ejemplo = (c) => {
  if (c.tipo === 'monto') return 1250500;
  if (c.tipo === 'kg') return 32.5;
  if (c.tipo === 'numero') return 15;
  if (c.tipo === 'fecha') return hoy;
  if (c.tipo === 'hora') return '08:30';
  if (c.tipo === 'si_no') return true;
  if (c.tipo === 'opcion') return c.opciones.at(-1);
  if (c.tipo === 'varias') return c.opciones;
  if (c.tipo === 'ref') return { id: 'k1', nombre: c.coleccion === 'cortes' ? 'Bola de lomo' : 'Carnicería y Granja Los Hermanos Fernández · 20/12/2026 · $ 1.250.500,00' };
  if (c.tipo === 'item') return { pos: 0, huella: 'x', texto: 'Tapa de asado · 32,50 kg · $ 10.500,00' };
  if (c.tipo === 'lista') return [1, 2, 3].map(() => Object.fromEntries(c.campos.map((x) => [x.k, ejemplo(x)])));
  return 'Carnicería y Granja Los Hermanos Fernández';
};
const tarjetaDe = (a, id) => ({ id, tipo: 'app', kind: 'arbol', accion: a.id, resumen: `${a.nombre}: Carnicería y Granja Los Hermanos Fernández`,
  datos: Object.fromEntries(a.campos.map((c) => [c.k, ejemplo(c)])), antes: Object.fromEntries(a.campos.filter((c) => c.antes).map((c) => [c.k, c.tipo === 'monto' ? 980000 : c.tipo === 'si_no' ? false : 'Lo que decía antes'])), avisos: [] });
const generales = ACCIONES.filter((a) => !a.herramienta);
const boletaB1 = { id: 'b1', nombre: `Carnicería Don Julio · ${hoy} · $ 105.000,00` };

// Respuestas de mentira: "sin facturar" arma la factura de la boleta b1; "factura" arma boleta y factura; lo demás, solo boleta.
let n = 0;
const chat = async ({ mensajes }) => {
  await new Promise((r) => setTimeout(r, 300));
  const t = mensajes.at(-1).texto.toLowerCase(); n += 1;
  if (t.includes('todas')) return { texto: 'Van todas.', acciones: generales.map((a) => tarjetaDe(a, `t${n}${a.id}`)) };
  if (t.includes('borrá')) return { texto: 'Te dejé la tarjeta para borrarla. Revisala bien.', acciones: [{ id: `b${n}`, tipo: 'app', kind: 'arbol', accion: 'boleta_borrar', resumen: 'Borrar una boleta: Carnicería Don Julio', datos: { boleta: boletaB1 }, antes: {}, avisos: [] }] };
  if (t.includes('corregí')) return { texto: 'Te dejé la boleta corregida. Fijate si está bien.', acciones: [{ id: `c${n}`, tipo: 'app', kind: 'arbol', accion: 'boleta_corregir', resumen: 'Corregir una boleta: Carnicería Don Julio', datos: { boleta: boletaB1, renglones: [{ producto: { id: 'p1', nombre: 'Nalga' }, kg: 12.5, precioKg: 10500 }] }, antes: { renglones: 'Nalga · 10 kg' }, avisos: ['Los precios que no me dijiste son los últimos que tenía guardados.'] }] };
  if (t.includes('subile')) return { texto: 'Te dejé el precio nuevo.', acciones: [{ id: `p${n}`, tipo: 'app', kind: 'arbol', accion: 'precio_cliente', resumen: 'Cambiar el precio de un cliente: Carnicería Don Julio', datos: { cliente: { id: 'k1', nombre: 'Carnicería Don Julio' }, producto: { id: 'p1', nombre: 'Nalga' }, precioKg: 11200 }, antes: { precioKg: 10500 }, avisos: [] }] };
  if (t.includes('rara')) return { texto: 'Te dejé la tarjeta.', acciones: [{ id: `r${n}`, tipo: 'app', kind: 'arbol', accion: 'no_existe', resumen: 'Algo que esta página no conoce', datos: {} }] };
  if (t.includes('pedidos')) return { texto: 'Para mañana hay 2 pedidos:\n- Lo de Marta: 20 kg de asado\n- Don Julio: 30 kg de nalga\n\n¿Querés armar el reparto?', acciones: [] };
  if (t.includes('algo nuevo')) return { texto: 'Te dejé la tarjeta.', acciones: [{ id: `x${n}`, tipo: 'app', kind: 'no_existe', resumen: 'Algo que esta página no conoce', datos: {} }] };
  if (t.includes('sin facturar')) return { texto: 'Te dejé la factura de esa boleta para que la revises.', acciones: [{ id: `f${n}`, tipo: 'app', kind: 'factura', resumen: 'Facturar a Carnicería Don Julio (1 boleta, IVA 10,5%)', datos: { boletaIds: ['b1'], clienteId: 'k1', clienteNombre: 'Carnicería Don Julio', ivaPct: 10.5, total: 105000 } }] };
  const facturar = t.includes('factur');
  return { texto: 'Te dejé la tarjeta con lo que entendí. Revisala y, si está bien, confirmala.', acciones: [{ id: `a${n}`, tipo: 'app', kind: 'boleta_nueva', resumen: `${facturar ? 'Boleta y factura nuevas' : 'Boleta nueva'} para Carnicería Don Julio (2 productos)`, datos: { clienteId: 'k1', cliente: 'Carnicería Don Julio', fecha: hoy, facturar, ivaPct: facturar ? 10.5 : undefined, renglones: [
    { productoId: 'p1', producto: 'Nalga', kg: 30, precioKg: 10500, fuente: 'ficha', subtotal: 315000 },
    { productoId: 'p2', producto: 'Peceto', kg: 12, precioKg: 13500, fuente: 'indicado', subtotal: 162000 }] } }] };
};

createRoot(document.getElementById('root')).render(<PantallaCelu chat={chat} alSalir={() => {}} />);
