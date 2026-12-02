// Lo que entra por el chat de la web o por WhatsApp (colección `pedidos`): qué tipo de cosa es
// y cómo se muestra. Lo que no es un pedido confirmado viene con un primer renglón "⚠ motivo".

/** Los pedidos que no se anotaron a mano. */
export const ORIGENES_CHAT = ['web', 'whatsapp'];

export const TIPOS_WEB = {
  presupuesto: { texto: 'Solicitud de presupuesto', fondo: '#dbeafe', color: '#1e40af', acento: '#2563eb' },
  pedido: { texto: 'Pedido', fondo: '#dcfce7', color: '#166534', acento: '#16a34a' },
  atender: { texto: 'Para atender', fondo: '#fef3c7', color: '#92400e', acento: '#d97706' },
  descartado: { texto: 'Pedido descartado', fondo: '#fee2e2', color: '#b91c1c', acento: '#dc2626' },
};

/** { tipo, motivo, renglones, telefono, nombre } de un pedido del chat. */
export const leerPedidoWeb = (pedido) => {
  const todos = pedido?.renglones || [];
  const aviso = String(todos[0]?.texto || '').startsWith('⚠') ? todos[0].texto.replace(/^⚠\s*/, '') : '';
  // Los anotados antes de que existiera la etiqueta se reconocen por el motivo.
  const tipo = pedido?.etiqueta === 'descartado' ? 'descartado'
    : pedido?.etiqueta === 'presupuesto' || aviso.startsWith('Pide presupuesto') ? 'presupuesto'
      : aviso ? 'atender' : 'pedido';
  // `cliente` viene como "Nombre · teléfono (web, …)".
  const [nombre, resto = ''] = String(pedido?.cliente || '').replace(/\s*\((?:web|whatsapp)[^)]*\)$/, '').split(' · ');
  return {
    tipo,
    // En un presupuesto el motivo repite el nombre del tipo.
    motivo: tipo === 'presupuesto' ? '' : aviso,
    renglones: aviso ? todos.slice(1) : todos,
    nombre: nombre || 'Sin nombre',
    telefono: resto.trim(),
  };
};
