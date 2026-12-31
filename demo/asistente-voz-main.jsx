// El chat de la compu con notas de audio: `npm run demo` y abrir /asistente-voz.html. Graba con el micrófono de verdad, pero lo que
// "entiende" es de mentira (window.__entiende): no hay IA ni base real. Lo último que se mandó queda en window.__audio.
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import ChatIA from '../src/components/escritorio/ChatIA.jsx';
import { FirebaseContext } from '../src/contexts/FirebaseContext.jsx';

localStorage.removeItem('mireparto_chat_ia_v1');
window.__entiende = 'Haceme una boleta para Carnicería Don Julio: 30 kg de nalga y 12,5 kg de peceto a 13.500.';
const esperar = () => new Promise((r) => { setTimeout(r, 900); });
window.__demoFunciones = {
  interpretarAudio: async (d) => { window.__audio = d; await esperar(); if (window.__falla) { const e = window.__falla; window.__falla = null; throw e; } return { texto: window.__entiende }; },
  consumoAsistente: () => ({ consultas: 0, entrada: 0, salida: 0, usd: 0, usdFinDeMes: 0, porMotor: {}, motores: [{ id: 'rapido', nombre: 'Rápido', detalle: '' }] }),
  chatAsistente: async (d) => { window.__chat = d; await esperar(); return { texto: 'Revisala y tocá Crear boleta.', acciones: [{ id: 'v1', tipo: 'app', kind: 'boleta_nueva', resumen: 'Boleta nueva para Carnicería Don Julio ' + (window.__renglones ? '(1 producto)' : '(2 productos)'), datos: { clienteId: 'k1', cliente: 'Carnicería Don Julio', fecha: '2026-12-30', facturar: false, ivaPct: 0, total: 483750, renglones: [
    ...(window.__renglones || [{ productoId: 'p1', producto: 'Nalga', kg: 30, precioKg: 10500, fuente: 'ficha', subtotal: 315000, conocido: { fuente: 'ficha', precioKg: 10500 } }, { productoId: 'p2', producto: 'Peceto', kg: 12.5, precioKg: 13500, fuente: 'indicado', subtotal: 168750, conocido: { fuente: 'ficha', precioKg: 12900 } }])] } }] }; },
};
createRoot(document.getElementById('root')).render(
  <FirebaseContext.Provider value={{ user: { uid: 'demo', isAnonymous: false, email: 'demo@local' } }}><div style={{ height: '100dvh', maxWidth: 440, margin: '0 auto' }}><ChatIA /></div></FirebaseContext.Provider>,
);
