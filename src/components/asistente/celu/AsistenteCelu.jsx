import React, { useCallback } from 'react';
import { httpsCallable } from 'firebase/functions';
import { signOut } from 'firebase/auth';
import { auth, functions } from '../../../firebase/config';
import { useFirebase } from '../../../contexts/FirebaseContext';
import PantallaCelu from './PantallaCelu';
import { olvidarCharla } from './charlaGuardada';
import IngresoGoogle from '../IngresoGoogle';
import '../asistente.css';

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
const LS_MOTOR = 'mireparto_asistente_motor';

// Ruta /celu: el asistente reducido para manejar desde el celular. La seguridad no cambia: el servidor sigue
// pidiendo una cuenta del equipo, y cada tarjeta se confirma con los permisos de quien está conectado.
const AsistenteCelu = () => {
  const { user, acceso } = useFirebase();
  const conGoogle = !!user && !user.isAnonymous;
  const chat = useCallback(
    async ({ mensajes, pantalla }) => (await chatAsistente({ mensajes, pantalla, motor: localStorage.getItem(LS_MOTOR) || 'rapido' })).data,
    []
  );
  if (!conGoogle) return <div className="as-chat" style={{ minHeight: '100dvh' }}><IngresoGoogle cuenta={null} /></div>;
  // Mientras no se sepa si es gerente no se muestra nada (PuertaPermisos deja pasar hasta tener la respuesta).
  if (!acceso.listo) return <p className="as-chat" style={{ minHeight: '100dvh', padding: 24 }} role="status">Revisando tu permiso…</p>;
  if (!acceso.esGerente) return <p className="as-chat" style={{ minHeight: '100dvh', padding: 24 }}>Esta pantalla es solo para gerentes.</p>;
  return <PantallaCelu chat={chat} alSalir={() => { olvidarCharla(); signOut(auth); }} />;
};

export default AsistenteCelu;
