// Mandar un comprobante al chat que el cliente tiene en "Mi cuenta" de la página de La Trinidad.
// Única parte que habla con el servidor: si cambia el nombre de la función o sus campos, se toca solo acá.
// La función está en functions/src/cuentasClientes.js (etapa de cuentas de clientes). Se le pasa solo la boleta: de qué cliente es lo decide el servidor.
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase/config';

const comprobanteAlChat = httpsCallable(functions, 'comprobanteAlChat', { timeout: 30000 });

/** Quién lo recibiría. No manda nada. Devuelve { cuentas: [{ nombre, local }], enviado: fecha ISO o null, whatsapp }. */
export const consultarChat = async (boletaId) => {
  const { data } = await comprobanteAlChat({ boletaId, enviar: false });
  if (!Array.isArray(data?.cuentas)) throw new Error('No pude averiguar si el cliente tiene cuenta. Probá de nuevo.');
  return { cuentas: data.cuentas, enviado: data.enviado || null, whatsapp: data.whatsapp || null };
};

/** Lo manda. Devuelve { whatsapp }: { numero, texto } para avisarle desde el WhatsApp de quien manda, o null. `reenviar`: la persona ya vio que estaba mandado y lo quiere mandar otra vez. */
export const mandarAlChat = async (boletaId, { reenviar = false } = {}) => {
  const { data } = await comprobanteAlChat({ boletaId, enviar: true, reenviar });
  if (data?.ok !== true) throw new Error('No se pudo confirmar el envío. Fijate antes de mandarlo de nuevo.');
  return { whatsapp: data.whatsapp || null };
};
