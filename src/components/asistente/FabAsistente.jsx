import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChatIA from '../escritorio/ChatIA';
import { EscritorioContext } from '../escritorio/EscritorioContext';
import { IconSparkles } from '../gestionSemanal/icons';
import { useFirebase } from '../../contexts/FirebaseContext';
import './FabAsistente.css';

// Hasta que se abre por primera vez, un globo avisa para qué es el botón.
const LS_VISTO = 'mireparto_asistente_visto';

// Botón flotante del asistente: está en todas las pantallas y abre el chat sin salir de ellas.
const FabAsistente = () => {
  const [abierto, setAbierto] = useState(false);
  const { user } = useFirebase();
  const sinGoogle = !user || user.isAnonymous;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const botonRef = useRef(null);
  const volverAlBoton = useRef(false);
  const [visto, setVisto] = useState(() => localStorage.getItem(LS_VISTO) === '1');

  const abrir = () => {
    setAbierto(true);
    setVisto(true);
    localStorage.setItem(LS_VISTO, '1');
  };
  const cerrar = useCallback(() => {
    volverAlBoton.current = true;
    setAbierto(false);
  }, []);

  // Al cerrar, el foco vuelve al botón (para quien usa teclado).
  useEffect(() => {
    if (!abierto && volverAlBoton.current) {
      volverAlBoton.current = false;
      botonRef.current?.focus();
    }
  }, [abierto]);

  const abrirRuta = useCallback(
    (ruta) => {
      navigate(ruta);
      // En el celular el panel tapa toda la pantalla: se cierra para que se vea la que abrió.
      if (window.matchMedia('(max-width: 640px)').matches) setAbierto(false);
      return true;
    },
    [navigate]
  );
  const escritorio = useMemo(() => ({ abrirRuta }), [abrirRuta]);

  useEffect(() => {
    if (!abierto) return undefined;
    const alTeclear = (e) => {
      if (e.key === 'Escape') cerrar();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [abierto, cerrar]);

  // La pantalla del celu ya es el asistente, y las del operario y el chofer van sin otros botones que confundan.
  if (['/celu', '/operario', '/chofer'].includes(pathname)) return null;

  if (!abierto) {
    return (
      <>
        {!visto && (
          <p className="fab-asistente__globo">
            {sinGoogle
              ? 'Para usar el asistente tenés que ingresar con tu cuenta de Google.'
              : '¿Necesitás ayuda? Preguntame cómo hacer las cosas.'}
          </p>
        )}
        <button
          ref={botonRef}
          type="button"
          className={`fab-asistente${visto ? '' : ' fab-asistente--nuevo'}`}
          // En Home AI abajo está la barra de tareas y el chat se abre como ventana: va más arriba.
          style={pathname === '/home-ai' ? { bottom: 110 } : undefined}
          onClick={abrir}
        >
          <IconSparkles />
          <span className="fab-asistente__texto">
            Asistente
            {sinGoogle && <small>Ingresá con Google</small>}
          </span>
        </button>
      </>
    );
  }

  return (
    <aside className="panel-asistente" role="dialog" aria-label="Asistente de Mi Reparto">
      <header className="panel-asistente__barra">
        <strong>Asistente</strong>
        <button type="button" onClick={cerrar} aria-label="Cerrar el asistente">
          ×
        </button>
      </header>
      <div className="panel-asistente__cuerpo">
        <EscritorioContext.Provider value={escritorio}>
          <ChatIA />
        </EscritorioContext.Provider>
      </div>
    </aside>
  );
};

export default FabAsistente;
