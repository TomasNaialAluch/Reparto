// Cargar un pedido a mano: el texto que escribe la persona se parte en renglones.
// Se corta por renglón nuevo, por ";" o por coma seguida de espacio ("12,5 kg" lleva coma y NO se corta).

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
