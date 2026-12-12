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
  IconLayers,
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
    desc: 'Mensajes de WhatsApp a clientes y pedidos que llegan',
    Icon: IconInbox,
  },
  {
    path: '/reparto',
    label: 'Mi Reparto',
    desc: 'Clientes del día y repartos guardados',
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
    path: '/noticias',
    soloInicio: true,
    label: 'Noticias',
    desc: 'Lo último del día, dólar, mercados y Boca',
    Icon: IconLayers,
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
