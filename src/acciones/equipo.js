// Lo que no escribe la página sino el servidor: personas del equipo y comprobantes por WhatsApp. Y el diseño del Inicio.
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../firebase/config';

/** { usuario, nombre, clave, permisos, horario }. El servidor revisa que quien pide sea gerente. */
export const crearPersona = httpsCallable(functions, 'equipoCrear');
/** { mail, nombre?, permisos?, horario?, activo?, clave? }: solo se cambia lo que viene. */
export const actualizarPersona = httpsCallable(functions, 'equipoActualizar');
/** Manda una boleta al WhatsApp del cliente. */
export const enviarPorWhatsApp = httpsCallable(functions, 'enviarBoleta', { timeout: 60000 });

const INICIO = () => doc(db, 'config', 'homeLayout');
export const guardarInicio = (diseno) => setDoc(INICIO(), { diseno, actualizado: Date.now() });
export const restaurarInicio = () => deleteDoc(INICIO());
