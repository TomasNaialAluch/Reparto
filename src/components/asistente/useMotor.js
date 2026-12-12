import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase/config';

const LS_KEY = 'mireparto_asistente_motor';
const consumoAsistente = httpsCallable(functions, 'consumoAsistente');

// El motor elegido se recuerda en cada equipo; el gasto del mes lo lleva el servidor y es de todos.
const useMotor = () => {
  const [motor, setMotor] = useState(() => localStorage.getItem(LS_KEY) || 'rapido');
  const [resumen, setResumen] = useState(null);

  const elegirMotor = useCallback((id) => {
    setMotor(id);
    localStorage.setItem(LS_KEY, id);
  }, []);

  const actualizarResumen = useCallback(() => {
    consumoAsistente()
      .then(({ data }) => setResumen(data))
      .catch(() => {}); // sin resumen la barra lo dice; el chat sigue andando
  }, []);

  useEffect(() => {
    actualizarResumen();
  }, [actualizarResumen]);

  return { motor, elegirMotor, resumen, actualizarResumen };
};

export default useMotor;
