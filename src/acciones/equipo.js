// Lo que no escribe la página sino el servidor: personas del equipo y comprobantes por WhatsApp. Y el diseño del Inicio.
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase/config';

/** { usuario, nombre, clave, permisos, horario }. El servidor revisa que quien pide sea gerente. */
export const crearPersona = httpsCallable(functions, 'equipoCrear');
/** { mail, nombre?, permisos?, horario?, activo?, clave? }: solo se cambia lo que viene. */
export const actualizarPersona = httpsCallable(functions, 'equipoActualizar');
/** Desde dónde entró cada uno: { mail?, estado?, q?, cursor?, id? } → { items, siguiente }. De a 10. */
export const listarAparatos = async (filtros) => (await httpsCallable(functions, 'equipoAparatos')(filtros)).data;
/** Cierra la sesión de un aparato: { id }. */
export const cerrarAparato = httpsCallable(functions, 'equipoCerrarAparato');
/** Manda una boleta al WhatsApp del cliente. */
export const enviarPorWhatsApp = httpsCallable(functions, 'enviarBoleta', { timeout: 60000 });

const INICIO = () => doc(db, 'config', 'homeLayout');
export const guardarInicio = (diseno) => setDoc(INICIO(), { diseno, actualizado: Date.now() });
export const restaurarInicio = () => deleteDoc(INICIO());

// ── Comprobantes al chat que el cliente tiene en "Mi cuenta" de la página de La Trinidad ──
// La función del servidor está en functions/src/cuentasClientes.js. Se le pasa solo la boleta: de qué cliente es lo decide el servidor.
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
