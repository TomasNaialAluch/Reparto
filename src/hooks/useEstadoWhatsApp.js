// Estado real del WhatsApp del bot: lo pregunta a Meta la función `estadoWhatsApp` (guarda 5 minutos).
// Mientras no hay respuesta, el estado es "verificando"; nunca se muestra verde sin confirmación de Meta.
import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

const consultar = httpsCallable(functions, 'estadoWhatsApp', { timeout: 30000 });
const CADA_MS = 5 * 60_000;

export const useEstadoWhatsApp = () => {
  const [estado, setEstado] = useState(null);
  const [verificando, setVerificando] = useState(true);

  const actualizar = useCallback(async (forzar = false) => {
    setVerificando(true);
    try {
      const { data } = await consultar(forzar ? { actualizar: true } : {});
      setEstado(data);
    } catch (err) {
      console.error('No se pudo verificar WhatsApp:', err);
      setEstado({
        nivel: 'desconocido', titulo: 'No se pudo verificar',
        detalle: 'La página no pudo consultar el estado. Se vuelve a probar en unos minutos.',
      });
    } finally {
      setVerificando(false);
    }
  }, []);

  useEffect(() => {
    actualizar();
    const intervalo = setInterval(() => actualizar(), CADA_MS);
    return () => clearInterval(intervalo);
  }, [actualizar]);

  return { estado, verificando, actualizar };
};
