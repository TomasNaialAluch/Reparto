// Demo de la segunda pantalla sin Firebase: ?vista=cliente, ?vista=control o ?vista=boleta. `npm run demo` y abrir /pantalla.html
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '@fontsource/inter';
import '@fontsource/oswald';
import '@fontsource/playfair-display';
import '../src/styles-rediseno.css';
import '../src/components/facturacion/facturacion.css';
import PantallaNegocio from '../src/pages/PantallaNegocio';
import PantallaControl from '../src/pages/PantallaControl';
import VistaComprobanteModal from '../src/components/facturacion/boletas/VistaComprobanteModal';

// Boleta larga y con saldo anterior: el saldo no tiene que verse en la pantalla del cliente.
const CORTES = ['Asado', 'Vacío', 'Bola de lomo sin tapa, cortada para milanesas finas', 'Nalga', 'Peceto', 'Falda', 'Matambre', 'Entraña'];
const renglones = CORTES.map((producto, i) => ({ producto, kg: 10 + i, precioKg: 10000, subtotal: (10 + i) * 10000 }));
const total = renglones.reduce((s, r) => s + r.subtotal, 0);
const BOLETA = { id: 'demo9AB3K7', clienteNombre: 'Carnicería Hermanos Díaz de la Avenida', fecha: '2026-12-30', renglones, total, aPagar: total + 555555, ajustes: [{ tipo: 'saldoAnterior', motivo: 'debe', monto: 555555 }] };
const CORTA = { ...BOLETA, clienteNombre: 'Carnicería Don Pepe', renglones: renglones.slice(0, 3), total: 330000, aPagar: 330000, ajustes: [] };

const q = new URLSearchParams(window.location.search);
const VISTAS = {
  control: <MemoryRouter><div className="rd"><PantallaControl /></div></MemoryRouter>,
  boleta: <VistaComprobanteModal boleta={q.has('corta') ? CORTA : BOLETA} ficha={null} onCerrar={() => {}} />,
};
createRoot(document.getElementById('root')).render(VISTAS[q.get('vista')] || <PantallaNegocio />);
