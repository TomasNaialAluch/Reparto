// Cola de decisiones que el sistema le pide a una persona. Cualquier parte de la app llama a pedir(decision)
// y espera la respuesta; la ventana (components/decisiones) las muestra de a una, en cualquier página.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ordenarCola } from '../utils/decisiones';
import { DecisionesContext } from './decisionesContext';

let contador = 0;

export const DecisionesProvider = ({ children }) => {
  const [pendientes, setPendientes] = useState([]);
  const [pospuestas, setPospuestas] = useState([]);
  const esperas = useRef(new Map());

  const pedir = useCallback((decision) => new Promise((resolver) => {
    contador += 1;
    const id = decision.id || `dec-${Date.now()}-${contador}`;
    esperas.current.set(id, resolver);
    setPendientes((prev) => [...prev, { ...decision, id, creada: new Date().toISOString() }]);
  }), []);

  const cerrar = useCallback((id, respuesta) => {
    esperas.current.get(id)?.(respuesta);
    esperas.current.delete(id);
    setPendientes((prev) => prev.filter((d) => d.id !== id));
    setPospuestas((prev) => prev.filter((x) => x !== id));
  }, []);

  const resolver = useCallback((id, respuesta) => cerrar(id, respuesta), [cerrar]);
  const cancelar = useCallback((id) => cerrar(id, null), [cerrar]);
  const posponer = useCallback((id) => setPospuestas((prev) => (prev.includes(id) ? prev : [...prev, id])), []);

  // Solo en desarrollo: permite probar la ventana desde la consola del navegador (window.__decisiones.pedir(...)).
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    window.__decisiones = { pedir };
    return () => { delete window.__decisiones; };
  }, [pedir]);

  const cola = useMemo(() => ordenarCola(pendientes, pospuestas), [pendientes, pospuestas]);
  const valor = useMemo(
    () => ({ pedir, cola, pospuestas, resolver, cancelar, posponer }),
    [pedir, cola, pospuestas, resolver, cancelar, posponer]
  );
  return <DecisionesContext.Provider value={valor}>{children}</DecisionesContext.Provider>;
};
