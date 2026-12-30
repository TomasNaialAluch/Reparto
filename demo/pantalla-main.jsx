// Demo de la segunda pantalla sin Firebase: ?vista=cliente o ?vista=control. `npm run demo` y abrir /pantalla.html
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '@fontsource/inter';
import '@fontsource/oswald';
import '@fontsource/playfair-display';
import '../src/styles-rediseno.css';
import PantallaNegocio from '../src/pages/PantallaNegocio';
import PantallaControl from '../src/pages/PantallaControl';

const vista = new URLSearchParams(window.location.search).get('vista');
createRoot(document.getElementById('root')).render(
  vista === 'control'
    ? <MemoryRouter><div className="rd"><PantallaControl /></div></MemoryRouter>
    : <PantallaNegocio />
);
