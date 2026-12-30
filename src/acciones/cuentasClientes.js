// Cuentas que los clientes se crean en la página de La Trinidad. Todo lo hace el servidor (functions/src/cuentasClientes.js),
// que revisa que quien pide sea gerente.
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase/config';

/** { estado, buscar, cursor, limite } → { items, siguiente }: de a páginas. */
export const listarCuentas = httpsCallable(functions, 'clienteCuentasListar');
/** { uid, buscar? } → { sugeridos }: fichas que podrían ser esa cuenta. */
export const sugerirFichas = httpsCallable(functions, 'clienteCuentaSugerencias');
/** { uid, accion: 'vincular' | 'desvincular' | 'bloquear' | 'desbloquear', clienteId?, comprobado? }. `comprobado`: el gerente ya lo llamó (hace falta si no confirmó su mail). */
export const actualizarCuenta = httpsCallable(functions, 'clienteCuentaActualizar');
/** { validarMail? } → { validarMail }: si se les pide a los clientes confirmar el mail al crear la cuenta. Sin datos, solo lee. */
export const ajustesDeCuentas = httpsCallable(functions, 'clienteCuentasAjustes');
