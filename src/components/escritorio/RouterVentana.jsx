import React, { useMemo, useRef, useState } from 'react';
import {
  UNSAFE_LocationContext as LocationContext,
  UNSAFE_NavigationContext as NavigationContext,
  UNSAFE_RouteContext as RouteContext,
  createPath,
  parsePath,
} from 'react-router-dom';

const RUTA_VACIA = { outlet: null, matches: [], isDataRoute: false };

const aPath = (to) => (typeof to === 'string' ? parsePath(to) : to);

let claveSeq = 0;
const crearLocation = (to, state = null) => {
  const p = aPath(to);
  return {
    pathname: p.pathname || '/',
    search: p.search || '',
    hash: p.hash || '',
    state,
    key: `w${claveSeq++}`,
  };
};

// React Router no permite un <Router> dentro de otro. Este componente reproduce lo que
// hace <Router> (contextos de navegación y ubicación) con un historial propio en memoria,
// para que cada ventana navegue por su cuenta sin tocar la URL de la app principal.
const RouterVentana = ({ initialPath, children }) => {
  const [estado, setEstado] = useState(() => ({ location: crearLocation(initialPath), tipo: 'POP' }));
  const historial = useRef({ pila: [estado.location], idx: 0 });

  const navigator = useMemo(() => {
    const ir = (tipo, to, state) => {
      const loc = crearLocation(to, state);
      const h = historial.current;
      if (tipo === 'PUSH') {
        h.pila = [...h.pila.slice(0, h.idx + 1), loc];
        h.idx = h.pila.length - 1;
      } else {
        h.pila = h.pila.map((l, i) => (i === h.idx ? loc : l));
      }
      setEstado({ location: loc, tipo });
    };
    return {
      createHref: (to) => createPath(aPath(to)),
      encodeLocation: (to) => {
        const p = aPath(to);
        return { pathname: p.pathname || '/', search: p.search || '', hash: p.hash || '' };
      },
      push: (to, state) => ir('PUSH', to, state),
      replace: (to, state) => ir('REPLACE', to, state),
      go: (delta) => {
        const h = historial.current;
        const idx = Math.min(h.pila.length - 1, Math.max(0, h.idx + delta));
        h.idx = idx;
        setEstado({ location: h.pila[idx], tipo: 'POP' });
      },
    };
  }, []);

  const navCtx = useMemo(() => ({ navigator, static: false, basename: '/' }), [navigator]);
  const locCtx = useMemo(
    () => ({ location: estado.location, navigationType: estado.tipo }),
    [estado]
  );

  return (
    <NavigationContext.Provider value={navCtx}>
      <LocationContext.Provider value={locCtx}>
        <RouteContext.Provider value={RUTA_VACIA}>{children}</RouteContext.Provider>
      </LocationContext.Provider>
    </NavigationContext.Provider>
  );
};

export default RouterVentana;
