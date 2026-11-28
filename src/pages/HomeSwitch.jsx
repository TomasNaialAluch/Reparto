import React, { Suspense, lazy, useEffect, useState } from 'react';
import Home from './Home';
import SelectorVista from '../components/tablero/SelectorVista';

const HomeTablero = lazy(() => import('./HomeTablero'));

const MIN_ANCHO_DESKTOP = 992;

function hayWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

// El inicio abre siempre con la lista de opciones. En desktop con WebGL aparece abajo
// el selector para pasar al tablero 3D; en el resto solo está la lista.
const HomeSwitch = () => {
  const [esDesktop, setEsDesktop] = useState(() => window.innerWidth >= MIN_ANCHO_DESKTOP);
  const [webgl] = useState(hayWebGL);
  const [vista, setVista] = useState('opciones');

  useEffect(() => {
    const onResize = () => setEsDesktop(window.innerWidth >= MIN_ANCHO_DESKTOP);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!esDesktop || !webgl) return <Home />;
  return (
    <>
      {vista === 'tablero' ? (
        <Suspense fallback={<div style={{ position: 'fixed', inset: 0, background: 'var(--color-bg)' }} />}>
          <HomeTablero />
        </Suspense>
      ) : (
        <Home />
      )}
      <SelectorVista vista={vista} onCambiar={setVista} />
    </>
  );
};

export default HomeSwitch;
