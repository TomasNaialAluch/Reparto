import React, { useRef } from 'react';
import NavbarAI from '../components/NavbarAI';
import FooterAI from '../components/FooterAI';
import Escritorio from '../components/escritorio/Escritorio';
import BarraTareas from '../components/escritorio/BarraTareas';
import useVentanas from '../components/escritorio/useVentanas';
import { APPS, CHAT_APP_PATH } from '../components/escritorio/appsData';

// Home AI: escritorio con ventanas que abren las pantallas reales del sistema.
const HomeAI = () => {
  const areaRef = useRef(null);
  const gestor = useVentanas(areaRef);
  const chatApp = APPS.find((a) => a.path === CHAT_APP_PATH);
  const chatAbierto = gestor.ventanas.some((v) => v.path === CHAT_APP_PATH && !v.minimizada);

  return (
    <div
      style={{
        fontFamily: "'Montserrat', sans-serif",
        backgroundColor: '#FAFBFF',
        color: '#333',
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <NavbarAI onToggleChat={() => gestor.abrir(chatApp)} isChatOpen={chatAbierto} />

      <Escritorio areaRef={areaRef} gestor={gestor} />

      <FooterAI>
        <BarraTareas gestor={gestor} />
      </FooterAI>
    </div>
  );
};

export default HomeAI;
