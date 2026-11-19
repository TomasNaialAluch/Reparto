import React from 'react';

// Pie de Home AI: hoy hace de barra de tareas del escritorio (recibe los botones como children)
const FooterAI = ({ children }) => {
  return (
    <footer
      style={{
        backgroundColor: '#A9D6E5',
        minHeight: '40px',
        position: 'relative',
        zIndex: 1000,
        flexShrink: 0,
      }}
    >
      {children}
    </footer>
  );
};

export default FooterAI;
