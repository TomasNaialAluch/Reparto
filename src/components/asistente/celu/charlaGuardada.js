// La charla del asistente queda guardada en este celular para no perderla al recargar.
export const CLAVE_CHARLA = 'mireparto_asistente_celu_v1';

/** Se borra al salir de la cuenta: tiene nombres y precios de clientes. */
export const olvidarCharla = () => { try { localStorage.removeItem(CLAVE_CHARLA); } catch { /* nada que borrar */ } };
