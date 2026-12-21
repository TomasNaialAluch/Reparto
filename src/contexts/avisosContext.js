import { createContext, useContext } from 'react';

/** { avisos, docs, loading, error, marcarVisto(ids), alertas, cerrarAlertas() } */
export const AvisosContext = createContext(null);

export const useAvisos = () => useContext(AvisosContext);

/** Cuántos avisos hay sin ver (los que hacen titilar la campanita y el logo). 0 si no hay proveedor de avisos. */
export const useCantidadNuevos = () => {
  const ctx = useContext(AvisosContext);
  return (ctx?.avisos || []).filter((a) => a.estado === 'nueva').length;
};
