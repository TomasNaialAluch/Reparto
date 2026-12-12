// Los días de envío del grupo, y lo que se mandó y contestó para un reparto.
import { useCallback, useEffect, useState } from 'react';
import {
  collection, doc, onSnapshot, query, serverTimestamp, setDoc, where,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { configVigente } from '../utils/clientesFijos';

export const useClientesFijos = (fechaReparto) => {
  const [config, setConfig] = useState(null);
  const [enviados, setEnviados] = useState({});
  const [respuestas, setRespuestas] = useState({});
  const [error, setError] = useState(null);

  const fallo = useCallback((err) => {
    console.error('Error en clientes fijos:', err);
    setError(err.message);
  }, []);

  useEffect(() => onSnapshot(
    doc(db, 'pedidos_config', 'clientes_fijos'),
    (snap) => setConfig(configVigente(snap.data())),
    fallo
  ), [fallo]);

  useEffect(() => {
    const porCliente = (coleccion, guardar) => onSnapshot(
      query(collection(db, coleccion), where('fechaReparto', '==', fechaReparto)),
      (snap) => guardar(Object.fromEntries(snap.docs.map((d) => [d.data().clienteId, d.data()]))),
      fallo
    );
    const cortarEnvios = porCliente('pedidos_fijos_envios', setEnviados);
    const cortarRespuestas = porCliente('pedidos_fijos_respuestas', setRespuestas);
    return () => { cortarEnvios(); cortarRespuestas(); };
  }, [fechaReparto, fallo]);

  const guardarConfig = useCallback(
    (cambios) => setDoc(doc(db, 'pedidos_config', 'clientes_fijos'), { ...cambios, updatedAt: serverTimestamp() }, { merge: true }),
    []
  );

  return { config, enviados, respuestas, error, guardarConfig };
};
