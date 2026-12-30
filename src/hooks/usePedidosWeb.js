// Lo que entró por el chat de la web o por WhatsApp y sigue sin resolver, lo más nuevo primero.
// Lo ya resuelto NO se baja con esto: es un historial que puede ser enorme y se pide de a poco
// (useHistorialPaginado) recién cuando alguien lo abre.
import { useMemo } from 'react';
import { eliminarPedido, marcarResuelto } from '../acciones/pedidos';
import { useAvisos } from '../contexts/avisosContext';

export const usePedidosWeb = () => {
  // La escucha es una sola para toda la app (AvisosProvider).
  const { docs, ultimoDelBot, loading, error, marcarVisto } = useAvisos();

  const pendientes = useMemo(
    () => docs
      .filter((p) => p.estado !== 'entregado')
      .sort((a, b) => String(b.creada || '').localeCompare(String(a.creada || ''))),
    [docs]
  );

  return { pendientes, ultimoDelBot, loading, error, marcarResuelto, eliminar: eliminarPedido, marcarVisto };
};
