import { createContext, useContext } from 'react';

/** { pedir(decision) => Promise<respuesta | null>, cola, resolver(id, respuesta), posponer(id), cancelar(id) } */
export const DecisionesContext = createContext(null);

/** Pide una decisión a la persona que está frente a la compu. Resuelve con la respuesta o null si la deja para después. */
export const useDecisiones = () => useContext(DecisionesContext);
