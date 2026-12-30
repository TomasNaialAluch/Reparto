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
import { sembrar } from './firebase-demo';
import { diaArgentina } from '../src/utils/presentacion';
import VistaComprobanteModal from '../src/components/facturacion/boletas/VistaComprobanteModal';

// Boleta larga y con saldo anterior: el saldo no tiene que verse en la pantalla del cliente.
const CORTES = ['Asado', 'Vacío', 'Bola de lomo sin tapa, cortada para milanesas finas', 'Nalga', 'Peceto', 'Falda', 'Matambre', 'Entraña'];
const renglones = CORTES.map((producto, i) => ({ producto, kg: 10 + i, precioKg: 10000, subtotal: (10 + i) * 10000 }));
const total = renglones.reduce((s, r) => s + r.subtotal, 0);
const BOLETA = { id: 'demo9AB3K7', clienteNombre: 'Carnicería Hermanos Díaz de la Avenida', fecha: '2026-12-30', renglones, total, aPagar: total + 555555, ajustes: [{ tipo: 'saldoAnterior', motivo: 'debe', monto: 555555 }] };
const CORTA = { ...BOLETA, clienteNombre: 'Carnicería Don Pepe', renglones: renglones.slice(0, 3), total: 330000, aPagar: 330000, ajustes: [] };

const q = new URLSearchParams(window.location.search);

// Clima, noticias y dólar INVENTADOS, solo para ver cómo quedan. Los de verdad los trae el servidor cada día.
const ahora = Date.now();
const LLUVIA = q.has('lluvia');
const ESTADOS = LLUVIA ? ['lluvia', 'lluvia', 'nublado', 'sol', 'sol', 'nublado'] : ['sol', 'sol', 'nublado', 'lluvia', 'sol', 'sol'];
const dias = ESTADOS.map((estado, i) => ({ fecha: diaArgentina(ahora + i * 864e5), max: 31 - i, min: 19 + (i % 3), estado }));
const nota = (id, tema, titulo, resumen) => ({ id, tema, titulo, resumen, fuente: 'Diario de ejemplo', link: 'https://example.com/', publicada: new Date(ahora).toISOString() });
sembrar('pantalla_publicidad', [{
  id: 'hoy',
  clima: { generado: ahora, dias },
  noticias: { fecha: diaArgentina(ahora), items: [
    nota('a1', 'carne', 'EJEMPLO: crece el consumo de carne de cerdo', 'Este es un texto de ejemplo. Acá va el resumen de una noticia del mundo de la carne, en dos o tres frases cortas y con palabras propias.'),
    nota('a2', 'economia', 'EJEMPLO: una noticia de economía del día', 'Este es un texto de ejemplo. Acá va el resumen de una noticia general, contado sin tomar partido.'),
  ] },
}]);
const pedir = window.fetch.bind(window);
window.fetch = (url, op) => (String(url).startsWith('https://dolarapi.com')
  ? Promise.resolve(new Response(JSON.stringify([['oficial', 'Oficial', 1000, 1050], ['blue', 'Blue', 1100, 1120]].map(([casa, nombre, compra, venta]) => ({ casa, nombre, compra, venta, fechaActualizacion: new Date(ahora).toISOString() })))))
  : pedir(url, op));
const VISTAS = {
  control: <MemoryRouter><div className="rd"><PantallaControl /></div></MemoryRouter>,
  boleta: <VistaComprobanteModal boleta={q.has('corta') ? CORTA : BOLETA} ficha={null} onCerrar={() => {}} />,
};
createRoot(document.getElementById('root')).render(VISTAS[q.get('vista')] || <PantallaNegocio />);
