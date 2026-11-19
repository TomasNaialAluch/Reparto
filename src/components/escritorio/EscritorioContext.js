import { createContext, useContext } from 'react';

// Permite que el contenido de una ventana (ej. el chat) le pida al escritorio abrir otra pantalla.
export const EscritorioContext = createContext({ abrirRuta: () => false });

export const useEscritorio = () => useContext(EscritorioContext);
