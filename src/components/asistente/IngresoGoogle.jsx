import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../../firebase/config';

// Lo que se ve en lugar del chat cuando con esa cuenta no se puede usar el asistente.
// `cuenta`: el correo de Google que no tiene permiso; sin cuenta, entraron como anónimos.
const IngresoGoogle = ({ cuenta }) => {
  const [abriendo, setAbriendo] = useState(false);
  const [fallo, setFallo] = useState(false);

  const ingresar = async () => {
    setAbriendo(true);
    setFallo(false);
    const proveedor = new GoogleAuthProvider();
    proveedor.setCustomParameters({ prompt: 'select_account' }); // siempre deja elegir la cuenta
    try {
      await signInWithPopup(auth, proveedor);
    } catch (error) {
      // Cerrar la ventanita no es un error: no se avisa nada.
      if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error.code)) setFallo(true);
    } finally {
      setAbriendo(false);
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center', color: '#1d3442' }}>
      <h2 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>
        {cuenta ? 'Esta cuenta no puede usar el asistente' : 'Entrá con Google para usar el asistente'}
      </h2>
      <p style={{ fontSize: 17, margin: 0, wordBreak: 'break-word' }}>
        {cuenta
          ? `Entraste como ${cuenta}. Probá con otra cuenta o pedile a quien administra Mi Reparto que agregue esta.`
          : 'Ahora estás con el acceso anónimo, y así el asistente no puede buscar tus datos.'}
      </p>
      <button
        type="button"
        onClick={ingresar}
        disabled={abriendo}
        style={{ minHeight: 56, border: 'none', borderRadius: 4, background: '#0f2336', borderBottom: '3px solid #b7892b', color: '#fff', fontSize: 18, fontWeight: 800, cursor: 'pointer' }}
      >
        {abriendo ? 'Abriendo Google…' : cuenta ? 'Cambiar de cuenta' : 'Ingresar con Google'}
      </button>
      {fallo && (
        <p role="alert" style={{ fontSize: 16, margin: 0, color: '#9b1c1c' }}>
          No se pudo ingresar. Probá de nuevo y, si aparece una ventanita de Google, dejala abrir.
        </p>
      )}
    </div>
  );
};

export default IngresoGoogle;
