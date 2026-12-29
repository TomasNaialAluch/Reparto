// Prueba de MUCHO volumen sin tocar la base real: miles de pedidos, mensajes, pagos y contactos inventados.
// Se abre en http://localhost:5190/volumen.html  (con `npm run demo`). Elegir pantalla con #hash: pedidos, bot, contactos, deudas, hoy.
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../src/pages/Pedidos.css';
import '../src/index.css';
import { sembrar } from './firebase-demo.js';
import { AvisosProvider } from '../src/contexts/AvisosProvider';
import { DecisionesProvider } from '../src/contexts/DecisionesProvider';
import Pedidos from '../src/pages/Pedidos.jsx';
import Contactos from '../src/pages/Contactos.jsx';
import GestionDeudas from '../src/pages/GestionDeudas.jsx';
import Hoy from '../src/pages/Hoy.jsx';
import { FirebaseProvider } from '../src/contexts/FirebaseContext';

const N_PEDIDOS = 5000; const N_MENSAJES = 3000; const N_PAGOS = 800; const N_CONTACTOS = 3000; const N_PERSONAS = 400;
const NOMBRES = ['Carnicería', 'Restaurante', 'Almacén', 'Pizzería', 'Rotisería', 'Parrilla', 'Hotel', 'Kiosco', 'Comedor', 'Cantina'];
const APELLIDOS = ['Don Julio', 'El Parral', 'Marta', 'Sur', 'Roma', 'La Esquina', 'Los Amigos', 'Norte', 'El Gaucho', 'Plaza', 'Díaz', 'Pérez', 'López', 'Gómez', 'Sosa'];
const nombre = (i) => `${NOMBRES[i % NOMBRES.length]} ${APELLIDOS[(i * 7) % APELLIDOS.length]} ${i}`;
const PRODUCTOS = ['pollo', 'milanesa', 'nalga', 'peceto', 'asado', 'huevo', 'bola de lomo', 'pata muslo'];
const iso = (minutosAtras) => new Date(Date.now() - minutosAtras * 60000).toISOString();
const dia = (minutosAtras) => iso(minutosAtras).slice(0, 10);

const contactos = Array.from({ length: N_CONTACTOS }, (_, i) => ({
  id: `c${i}`, nombre: nombre(i), nombreNormalizado: nombre(i).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
  roles: { cliente: i % 5 !== 0, proveedor: i % 5 === 0 }, activo: i % 40 !== 0, etiquetas: i % 3 === 0 ? ['zona sur'] : [], contacto: { telefono: `11${String(40000000 + i).slice(0, 8)}` },
}));

// Pedidos del chat: la mayoría resueltos, 120 abiertos.
const pedidos = Array.from({ length: N_PEDIDOS }, (_, i) => {
  const m = i * 9; // un pedido cada 9 minutos hacia atrás
  const abierto = i < 120;
  return {
    id: `p${i}`, fecha: dia(m), cliente: `${nombre(i)} · 11${String(50000000 + i)} (${i % 2 ? 'whatsapp' : 'web'})`, estado: abierto ? (i % 3 ? 'pendiente' : 'armado') : 'entregado',
    origen: i % 2 ? 'whatsapp' : 'web', creada: iso(m), etiqueta: i % 11 === 0 ? 'presupuesto' : undefined,
    renglones: (i % 11 === 0 ? [{ id: 'a', texto: '⚠ Pide presupuesto' }] : []).concat([{ id: 'x', texto: `${2 + (i % 9)} kg ${PRODUCTOS[i % PRODUCTOS.length]}`, kg: '', hecha: false }]),
  };
});

// Mensajes: 1500 respuestas sin revisar (mitad saludos), el resto revisadas, y salientes.
const mensajes = Array.from({ length: N_MENSAJES }, (_, i) => {
  const entrante = i % 3 !== 0;
  const pendiente = entrante && i < 2250;
  const charla = i % 2 === 0;
  return {
    id: `m${i}`, direccion: entrante ? 'entrante' : 'saliente', cliente: nombre(i * 3), clienteId: null, fecha: dia(i * 4),
    texto: charla ? ['hola', 'gracias', 'buen día', 'ok'][i % 4] : `${3 + (i % 8)} kg ${PRODUCTOS[i % PRODUCTOS.length]}\n${2 + (i % 5)} ${PRODUCTOS[(i + 3) % PRODUCTOS.length]}`,
    estado: !entrante ? 'enviado' : pendiente ? 'nuevo' : (i % 2 ? 'procesado' : 'descartado'), origen: 'whatsapp', pedidoId: null, creada: iso(i * 4),
  };
});

const pagos = Array.from({ length: N_PAGOS }, (_, i) => ({
  id: `g${i}`, cliente: nombre(i * 5), telefono: `11${String(60000000 + i)}`, monto: 15000 + i * 130, estado: i < 350 ? 'por_confirmar' : (i % 2 ? 'confirmado' : 'rechazado'), creada: iso(i * 17), posibleDuplicado: i % 50 === 0,
}));

const personas = Array.from({ length: N_PERSONAS }, (_, i) => ({ id: `d${i}`, nombre: `Persona ${i} ${APELLIDOS[i % APELLIDOS.length]}`, createdAt: iso(i) }));
const movimientos = Array.from({ length: N_PERSONAS * 12 }, (_, i) => ({ id: `mv${i}`, personaId: `d${i % N_PERSONAS}`, tipo: i % 3 ? 'suma' : 'resta', monto: 1000 + (i % 40) * 250, fecha: dia(i * 60), descripcion: `Movimiento ${i}` }));

sembrar('contactos', contactos); sembrar('pedidos', pedidos); sembrar('pedidos_mensajes', mensajes); sembrar('pagos_recibidos', pagos);
sembrar('deudaPersonas', personas); sembrar('deudaMovimientos', movimientos);

const pantalla = (window.location.hash.replace('#', '') || 'bot').split('?');
const entradas = { pedidos: '/pedidos', bot: '/bot', contactos: '/contactos', deudas: '/deudas', hoy: '/hoy' };
const Contenido = () => {
  const [nombrePantalla, pestana] = pantalla;
  if (nombrePantalla === 'contactos') return <Contactos />;
  if (nombrePantalla === 'deudas') return <GestionDeudas />;
  if (nombrePantalla === 'hoy') return <Hoy />;
  return <Pedidos zona={nombrePantalla === 'bot' ? 'sale' : 'entra'} />;
};
// `?pestana=` se lee de la ruta del router en memoria
const inicial = `${entradas[pantalla[0]] || '/bot'}${pantalla[1] ? `?${pantalla[1]}` : ''}`;

createRoot(document.getElementById('root')).render(
  <MemoryRouter initialEntries={[inicial]}>
    <FirebaseProvider>
    <AvisosProvider>
      <DecisionesProvider>
        <div style={{ background: '#fff8e1', padding: '6px 20px', fontSize: 14 }}>
          MODO DEMO con mucho volumen ({N_PEDIDOS} pedidos, {N_MENSAJES} mensajes, {N_PAGOS} pagos, {N_CONTACTOS} contactos). No toca la base real.
        </div>
        <Contenido />
      </DecisionesProvider>
    </AvisosProvider>
    </FirebaseProvider>
  </MemoryRouter>
);
