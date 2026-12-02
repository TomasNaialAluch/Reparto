// Gemini como lo usa el bot (chat de la página y WhatsApp), dejando constancia de los fallos.
import { logger } from 'firebase-functions';
import { crearLlm, listarModelos } from './llm.js';

const gemini = crearLlm({
  alUsarModelo: (modelo) => logger.info('Gemini: modelo en uso', { modelo }),
  alFallar: (intento) => logger.warn('Gemini: intento fallido', intento),
});

/** Igual que Gemini, pero deja constancia de por qué falló (sin el texto del cliente). */
export const llm = async (entrada) => {
  try {
    const salida = await gemini(entrada);
    if (!salida) logger.warn('Gemini devolvió una salida que no sirve', { preguntas: entrada.faq.length });
    return salida;
  } catch (error) {
    logger.error('Gemini falló', { mensaje: error?.message, codigo: error?.status || error?.code });
    if ((error?.status || error?.code) === 404) {
      // El modelo configurado no existe en este proyecto: se deja en el registro cuáles sí hay.
      try {
        logger.warn('Modelos Gemini disponibles', { modelos: await listarModelos() });
      } catch (e) {
        logger.warn('No se pudo listar los modelos', { mensaje: e?.message });
      }
    }
    throw error;
  }
};
