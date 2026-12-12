import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChatIA from '../escritorio/ChatIA';
import { EscritorioContext } from '../escritorio/EscritorioContext';
import { IconSparkles } from '../gestionSemanal/icons';
import './FabAsistente.css';

// En Home AI el chat ya está en su propia ventana.
const OCULTO_EN = ['/home-ai'];

// Botón flotante del asistente: está en todas las pantallas y abre el chat sin salir de ellas.
const FabAsistente = () => {
  const [abierto, setAbierto] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();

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
      if (e.key === 'Escape') setAbierto(false);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [abierto]);

  if (OCULTO_EN.includes(pathname)) return null;

  if (!abierto) {
    return (
      <button type="button" className="fab-asistente" onClick={() => setAbierto(true)} aria-label="Abrir el asistente">
        <IconSparkles />
        <span>Asistente</span>
      </button>
    );
  }

  return (
    <aside className="panel-asistente" role="dialog" aria-label="Asistente de Mi Reparto">
      <header className="panel-asistente__barra">
        <strong>Asistente</strong>
        <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar el asistente">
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
