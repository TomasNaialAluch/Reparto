import React, { Suspense, lazy, useEffect, useState } from 'react';
import Home from './Home';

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

// En desktop con WebGL muestra el tablero 3D; en el resto, el home clásico.
const HomeSwitch = () => {
  const [esDesktop, setEsDesktop] = useState(() => window.innerWidth >= MIN_ANCHO_DESKTOP);
  const [webgl] = useState(hayWebGL);

  useEffect(() => {
    const onResize = () => setEsDesktop(window.innerWidth >= MIN_ANCHO_DESKTOP);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!esDesktop || !webgl) return <Home />;
  return (
    <Suspense fallback={<div style={{ position: 'fixed', inset: 0, background: '#02060c' }} />}>
      <HomeTablero />
    </Suspense>
  );
};

export default HomeSwitch;
