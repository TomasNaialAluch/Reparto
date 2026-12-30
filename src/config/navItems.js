import {
  IconTruck,
  IconUsers,
  IconBank,
  IconChart,
  IconSettings,
  IconClipboard,
  IconReceipt,
  IconCalendar,
  IconInbox,
  IconChat,
  IconMap,
} from '../components/gestionSemanal/icons';

export const NAV_ITEMS = [
  {
    path: '/hoy',
    label: 'Hoja del día',
    desc: 'Pedidos, cobros, pagos, deudores y pesadas',
    Icon: IconCalendar,
  },
  {
    path: '/pedidos',
    label: 'Pedidos',
    desc: 'Lo que entra: pedidos, respuestas y pagos de los clientes',
    Icon: IconInbox,
  },
  {
    path: '/bot',
    label: 'Bot de WhatsApp',
    desc: 'Lo que sale: precios, respuestas y mensaje a clientes fijos',
    Icon: IconChat,
  },
  {
    path: '/zonas',
    label: 'Zonas',
    desc: 'Recorridos, zonas en el mapa y grupos de clientes',
    Icon: IconMap,
  },
  {
    path: '/reparto',
    label: 'Mi Reparto',
    desc: 'Clientes del día y repartos guardados',
    Icon: IconTruck,
  },
  {
    path: '/entregas',
    label: 'Entregas y cobros',
    desc: 'Dónde va la camioneta y qué entregó y cobró el chofer',
    Icon: IconTruck,
  },
  {
    path: '/operario',
    label: 'Kilos y stock',
    desc: 'Pantalla del operario: kilos de los pedidos y stock real',
    Icon: IconClipboard,
  },
  {
    path: '/chofer',
    label: 'Mis entregas',
    desc: 'Pantalla del chofer: entregas, cobros y ubicación',
    Icon: IconTruck,
  },
  {
    path: '/saldo-proveedores',
    label: 'Saldo Proveedores',
    desc: 'Calculá y guardá saldos de proveedores',
    Icon: IconUsers,
  },
  {
    // Solo en Inicio: no se muestra en la barra flotante para no saturarla.
    path: '/contactos',
    soloInicio: true,
    label: 'Proveedores y Clientes',
    desc: 'Creá, mirá y editá tus proveedores y clientes',
    Icon: IconUsers,
  },
  {
    path: '/transferencias',
    label: 'Transferencias',
    desc: 'Transferencias vs boletas vendidas',
    Icon: IconBank,
  },
  {
    path: '/gestion-semanal',
    key: 'gestion-semanal',
    label: 'Gestión Semanal',
    desc: 'Gestión semanal y cierre de caja',
    Icon: IconChart,
    submenu: [
      { path: '/balance', label: 'Balance' },
    ],
  },
  {
    path: '/facturacion',
    label: 'Facturación',
    desc: 'Generá y gestioná tus facturas',
    Icon: IconReceipt,
  },
  {
    key: 'herramientas',
    label: 'Herramientas',
    desc: 'Dólar, asistente, precios y más',
    Icon: IconSettings,
    submenu: [
      { path: '/dolar',           label: 'DolarHoy' },
      { path: '/asistente',       label: 'Asistente' },
      { path: '/contador',        label: 'Contador' },
      { path: '/lista-precios',   label: 'Lista de Precios' },
      { path: '/precios-clientes',label: 'Precios Clientes' },
    ],
  },
  {
    key: 'gestion',
    label: 'Gestión',
    desc: 'Deudas y libro de cheques',
    Icon: IconClipboard,
    submenu: [
      { path: '/gestion-deudas',  label: 'Deudas' },
      { path: '/libro-cheques',   label: 'Libro de Cheques' },
      { path: '/tablas-precios',  label: 'Lista de Precios' },
    ],
  },
];
