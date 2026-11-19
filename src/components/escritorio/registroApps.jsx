import React, { memo } from 'react';
import { Routes, Route } from 'react-router-dom';
import RouterVentana from './RouterVentana';
import { PAGINAS } from './appsData';

// Cada ventana tiene su propio historial en memoria: los links y navegaciones de la
// página quedan dentro de la ventana y no mueven la app principal.
const ContenidoVentana = ({ path }) => (
  <RouterVentana initialPath={path}>
    <Routes>
      {Object.entries(PAGINAS).map(([p, Comp]) => (
        <Route key={p} path={p} element={React.createElement(Comp)} />
      ))}
      <Route path="*" element={<div style={{ padding: 24 }}>Pantalla no disponible en ventana.</div>} />
    </Routes>
  </RouterVentana>
);

export default memo(ContenidoVentana);
