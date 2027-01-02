// Lo que el bot le ofrece a un cliente ya identificado por su teléfono: menú propio, últimos pedidos
// e informe de pagos. Son funciones puras: no tocan Firebase ni Meta, así se prueban solas.
import { normalizarTelefonoAR } from './compartido/whatsapp.js';
import { NOMBRE_NEGOCIO } from './compartido/pedidosBot.js';

export const CANTIDAD_PEDIDOS = 3;
export const MAX_MONTO_PAGO = 100_000_000;
const TIPOS_COMPROBANTE = /^(image\/(jpeg|png|webp)|application\/pdf)$/;

/** ¿Es el teléfono principal de la ficha? Los extras ven pedidos pero no informan pagos. */
export const esTitular = (cliente, telefono) => {
  const buscado = normalizarTelefonoAR(telefono);
  return !!buscado && normalizarTelefonoAR(cliente?.contacto?.telefono) === buscado;
};

/** ¿El archivo que mandó puede ser un comprobante? Foto (jpg, png, webp) o PDF. */
export const comprobanteValido = (archivo) => !!archivo?.id && TIPOS_COMPROBANTE.test(String(archivo.mime || '').toLowerCase());

/** Opciones de la lista desplegable de WhatsApp. El `id` es el número que ya entiende el bot al escribir. */
export const filasMenu = ({ identificado = false, titular = false } = {}) => [
  { id: '1', title: 'Hacer un pedido' },
  { id: '2', title: 'Pedir presupuesto' },
  { id: '3', title: 'Horarios y ubicación' },
  { id: '4', title: identificado ? 'Mis precios' : 'Pedir precios' },
  { id: '5', title: 'Ver promociones' },
  { id: '6', title: identificado ? 'Mis últimos pedidos' : 'Estado de mi pedido' },
  { id: '7', title: identificado ? 'Hablar con una persona' : 'Otra consulta' },
  ...(identificado && titular ? [{ id: '8', title: 'Informar un pago', description: 'Con el comprobante de la transferencia' }] : []),
];

/** El mismo menú en texto, por si la lista no se puede mandar. */
export const textoMenuDe = (filas) => [
  `Hola! Somos ${NOMBRE_NEGOCIO}. ¿Qué querés hacer?`,
  '',
  ...filas.map((f) => `${f.id}. ${f.title}`),
  '',
  'Respondé con el número de la opción.',
].join('\n');

const fechaCorta = (fecha) => {
  const [, m, d] = String(fecha || '').split('-');
  return m && d ? `${Number(d)}/${Number(m)}` : '';
};

const ESTADO_PEDIDO = { pendiente: 'en preparación', armado: 'armado, sale en el reparto', entregado: 'entregado' };

/** Los últimos pedidos de un cliente, del más nuevo al más viejo. Nunca mezcla clientes. */
export const ultimosPedidosDe = (pedidos = [], clienteId, cantidad = CANTIDAD_PEDIDOS) => {
  if (!clienteId) return [];
  return pedidos
    .filter((p) => p.clienteId === clienteId && Array.isArray(p.renglones) && p.renglones.length > 0)
    .sort((a, b) => String(b.fecha + (b.creada || '')).localeCompare(String(a.fecha + (a.creada || ''))))
    .slice(0, cantidad)
    .map((p) => ({
      fecha: p.fecha,
      estado: p.estado,
      renglones: p.renglones.map((r) => (typeof r === 'string' ? r : r.texto)).filter(Boolean),
    }));
};

/** "Tus últimos pedidos": fecha, estado y lo pedido. Sin precios ni saldos. */
export const textoUltimosPedidos = (pedidos = []) => {
  if (pedidos.length === 0) return 'No encontramos pedidos tuyos todavía. Si querés hacer uno, escribí "menú".';
  const bloques = pedidos.map((p) => {
    const estado = ESTADO_PEDIDO[p.estado] ? ` (${ESTADO_PEDIDO[p.estado]})` : '';
    return [`• ${fechaCorta(p.fecha) || 'Sin fecha'}${estado}`, ...p.renglones.map((r) => `  ${r}`)].join('\n');
  });
  return [pedidos.length === 1 ? 'Tu último pedido:' : `Tus últimos ${pedidos.length} pedidos:`, '', bloques.join('\n\n')].join('\n');
};

const plata = (n) => `$${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
export const formatoMonto = plata;

/** "150.000", "$150000", "150000,50", "150 mil" → número, o NaN si no sirve o es absurdo. */
export const leerMonto = (texto) => {
  let t = String(texto ?? '').toLowerCase().replace(/pesos|ars|\$/g, '').trim();
  const mil = /\bmil\b/.test(t);
  t = t.replace(/\bmil\b/, '').replace(/\s/g, '');
  if (!t || /[^\d.,]/.test(t)) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  let n = Number(t);
  if (mil) n *= 1000;
  n = Math.round(n * 100) / 100;
  return Number.isFinite(n) && n > 0 && n <= MAX_MONTO_PAGO ? n : NaN;
};
