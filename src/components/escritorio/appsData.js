import { NAV_ITEMS } from '../../config/navItems';
import { IconSparkles } from '../gestionSemanal/icons';
import ChatIA from './ChatIA';

import Hoy from '../../pages/Hoy';
import Pedidos from '../../pages/Pedidos';
import Bot from '../../pages/Bot';
import MiReparto from '../../pages/MiReparto';
import SaldoClientes from '../../pages/SaldoClientes';
import Contactos from '../../pages/Contactos';
import Transferencias from '../../pages/Transferencias';
import GestionSemanal from '../../pages/GestionSemanal';
import Balance from '../../pages/Balance';
import Facturacion from '../../pages/Facturacion';
import DolarHoy from '../../pages/DolarHoy';
import Asistente from '../../pages/Asistente';
import Contador from '../../pages/Contador';
import ListaPrecios from '../../pages/ListaPrecios';
import PreciosClientes from '../../pages/PreciosClientes';
import GestionDeudas from '../../pages/GestionDeudas';
import LibroCheques from '../../pages/LibroCheques';
import TablasPrecios from '../../pages/TablasPrecios';
import ZonasReparto from '../../pages/ZonasReparto';

// path -> componente de página real (las mismas que usa el router principal)
export const PAGINAS = {
  '/hoy': Hoy,
  '/pedidos': Pedidos,
  '/bot': Bot,
  '/zonas': ZonasReparto,
  '/reparto': MiReparto,
  '/mi-reparto': MiReparto,
  '/saldo-proveedores': SaldoClientes,
  '/contactos': Contactos,
  '/transferencias': Transferencias,
  '/gestion-semanal': GestionSemanal,
  '/balance': Balance,
  '/facturacion': Facturacion,
  '/dolar': DolarHoy,
  '/asistente': Asistente,
  '/contador': Contador,
  '/lista-precios': ListaPrecios,
  '/precios-clientes': PreciosClientes,
  '/gestion-deudas': GestionDeudas,
  '/libro-cheques': LibroCheques,
  '/tablas-precios': TablasPrecios,
  '/chat-ia': ChatIA,
};

// Lista plana de apps abribles: cada link y sub-link de NAV_ITEMS (el sub-link hereda el ícono)
export const APPS = (() => {
  const out = [];
  const vistos = new Set();
  const agregar = (path, label, Icon) => {
    if (!path || vistos.has(path) || !PAGINAS[path]) return;
    vistos.add(path);
    out.push({ path, label, Icon });
  };
  agregar('/chat-ia', 'Chat IA', IconSparkles);
  NAV_ITEMS.forEach((it) => {
    agregar(it.path, it.label, it.Icon);
    (it.submenu || []).forEach((s) => agregar(s.path, s.label, it.Icon));
  });
  out[0].tam = { w: 470, h: 640 }; // el chat abre más angosto y alto
  out[0].derecha = true; // y a la derecha, para no tapar las pantallas que abre
  return out;
})();

export const CHAT_APP_PATH = '/chat-ia';

export const appPorPath = (path) => APPS.find((a) => a.path === path);
