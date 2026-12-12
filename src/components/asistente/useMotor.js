import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase/config';

const LS_KEY = 'mireparto_asistente_motor';
const consumoAsistente = httpsCallable(functions, 'consumoAsistente');

// El motor elegido se recuerda en cada equipo; el gasto del mes lo lleva el servidor y es de todos.
// `uid`: la sesión actual (null si todavía no se puede usar el asistente).
const useMotor = (uid) => {
  const [motor, setMotor] = useState(() => localStorage.getItem(LS_KEY) || 'rapido');
  const [resumen, setResumen] = useState(null);
  // Sesión a la que el servidor rechazó por no estar en la lista.
  const [rechazada, setRechazada] = useState(null);

  const elegirMotor = useCallback((id) => {
    setMotor(id);
    localStorage.setItem(LS_KEY, id);
  }, []);

  const actualizarResumen = useCallback(() => {
    if (!uid) return;
    consumoAsistente()
      .then(({ data }) => setResumen(data))
      .catch((error) => {
        // Otros errores: sin resumen la barra lo dice y el chat sigue andando.
        if (error.code === 'functions/permission-denied') setRechazada(uid);
      });
  }, [uid]);

  useEffect(() => {
    actualizarResumen();
  }, [actualizarResumen]);

  return { motor, elegirMotor, resumen, actualizarResumen, sinPermiso: rechazada !== null && rechazada === uid };
};

export default useMotor;
