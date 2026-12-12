import { createContext, useContext } from 'react';

/** { avisos, docs, loading, error, marcarVisto(ids), alertas, cerrarAlertas() } */
export const AvisosContext = createContext(null);

export const useAvisos = () => useContext(AvisosContext);
