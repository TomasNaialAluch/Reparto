// Lo que entra por el chat de la web o por WhatsApp (colección `pedidos`): qué tipo de cosa es
// y cómo se muestra. Lo que no es un pedido confirmado viene con un primer renglón "⚠ motivo".

/** Los pedidos que no se anotaron a mano. */
export const ORIGENES_CHAT = ['web', 'whatsapp'];

export const TIPOS_WEB = {
  presupuesto: { texto: 'Solicitud de presupuesto', fondo: '#f6ecd6', color: '#6b4200', acento: '#b7892b' },
  pedido: { texto: 'Pedido', fondo: '#e4eaf0', color: '#0f2336', acento: '#0f2336' },
  atender: { texto: 'Para atender', fondo: '#fef3c7', color: '#6b4200', acento: '#b7892b' },
  descartado: { texto: 'Lo canceló', fondo: '#fee2e2', color: '#8b1c26', acento: '#8b1c26' },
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
