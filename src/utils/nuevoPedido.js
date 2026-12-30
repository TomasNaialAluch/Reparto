// Cargar un pedido a mano: el texto que escribe la persona se parte en renglones.
// Se corta por renglón nuevo, por ";" o por coma seguida de espacio ("12,5 kg" lleva coma y NO se corta).
import { consumidorFinalDe } from './consumidorFinal';
import { normalizarNombre } from './nombres';

export const partirRenglones = (texto) => String(texto || '')
  .split(/\n|;|,\s+/)
  .map((r) => r.trim().replace(/^[-•*]\s*/, ''))
  .filter(Boolean);

/** Qué falta para crear el pedido, o '' si está listo. */
export const faltaParaPedido = (cliente, texto) => {
  if (!String(cliente?.nombre || '').trim()) return 'Elegí el cliente.';
  if (partirRenglones(texto).length === 0) return 'Escribí al menos un renglón, por ejemplo "130 kg de carre".';
  return '';
};

/**
 * Para quién es el pedido según lo escrito en el buscador:
 *  - vacío: Consumidor final;
 *  - igual al nombre (o alias) de una ficha: esa ficha, aunque no se la haya tocado en la lista;
 *  - cualquier otro nombre: queda anotado tal cual, sin ficha (`sinFicha`), y la boleta se propone a Consumidor final.
 */
export const clienteDeTexto = (clientes = [], texto = '') => {
  const nombre = String(texto || '').trim().replace(/\s+/g, ' ');
  if (!nombre) return consumidorFinalDe(clientes);
  const n = normalizarNombre(nombre);
  const cf = consumidorFinalDe(clientes);
  if (normalizarNombre(cf.nombre) === n) return cf;
  return clientes.find((c) => normalizarNombre(c.nombre) === n)
    || clientes.find((c) => (c.alias || []).some((a) => normalizarNombre(a) === n))
    || { id: null, nombre, sinFicha: true };
};
