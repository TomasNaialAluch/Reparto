import React, { useCallback } from 'react';
import { httpsCallable } from 'firebase/functions';
import { signOut } from 'firebase/auth';
import { auth, functions } from '../../../firebase/config';
import { useFirebase } from '../../../contexts/FirebaseContext';
import PantallaCelu from './PantallaCelu';
import IngresoGoogle from '../IngresoGoogle';
import '../asistente.css';

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
const LS_MOTOR = 'mireparto_asistente_motor';

// Ruta /celu: el asistente reducido para manejar desde el celular. La seguridad no cambia: el servidor sigue
// pidiendo una cuenta del equipo, y cada tarjeta se confirma con los permisos de quien está conectado.
const AsistenteCelu = () => {
  const { user } = useFirebase();
  const conGoogle = !!user && !user.isAnonymous;
  const chat = useCallback(
    async ({ mensajes, pantalla }) => (await chatAsistente({ mensajes, pantalla, motor: localStorage.getItem(LS_MOTOR) || 'rapido' })).data,
    []
  );
  if (!conGoogle) return <div className="as-chat" style={{ minHeight: '100dvh' }}><IngresoGoogle cuenta={null} /></div>;
  return <PantallaCelu chat={chat} alSalir={() => signOut(auth)} />;
};

export default AsistenteCelu;
