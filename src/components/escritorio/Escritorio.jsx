import React from 'react';
import Ventana from './Ventana';
import ContenidoVentana from './registroApps';
import { APPS, appPorPath } from './appsData';
import { EscritorioContext } from './EscritorioContext';

const IconoApp = ({ app, onAbrir, abierta }) => {
  const { Icon } = app;
  return (
    <button
      type="button"
      onClick={() => onAbrir(app)}
      title={app.label}
      style={{
        width: 92,
        background: 'transparent',
        border: 'none',
        padding: '6px 4px',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        borderRadius: 10,
        color: 'white',
        fontFamily: "'Montserrat', sans-serif",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.14)')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      <span
        style={{
          position: 'relative',
          width: 52,
          height: 52,
          borderRadius: 14,
          background: 'rgba(255,255,255,0.16)',
          border: '1px solid rgba(255,255,255,0.32)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {Icon && <Icon size={26} />}
        {abierta && (
          <span
            style={{ position: 'absolute', bottom: -4, width: 6, height: 6, borderRadius: '50%', background: '#BEE3DB' }}
          />
        )}
      </span>
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          lineHeight: 1.15,
          textAlign: 'center',
          textShadow: '0 1px 4px rgba(0,0,0,0.7)',
        }}
      >
        {app.label}
      </span>
    </button>
  );
};

const Escritorio = ({ areaRef, gestor }) => {
  const { ventanas, activaId, abrir, enfocar, cerrar, minimizar, alternarMax } = gestor;
  const abiertas = new Set(ventanas.map((v) => v.path));
  const ctx = React.useMemo(
    () => ({
      abrirRuta: (ruta) => {
        const app = appPorPath(ruta);
        if (app) abrir(app, { detras: true });
        return !!app;
      },
    }),
    [abrir]
  );

  return (
    <EscritorioContext.Provider value={ctx}>
    <div
      ref={areaRef}
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 0,
        overflow: 'hidden',
        backgroundImage: 'url(/fondo.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(15,24,32,0.5)' }} />

      <div
        style={{
          position: 'absolute',
          top: 8,
          left: 8,
          bottom: 8,
          display: 'flex',
          flexDirection: 'column',
          flexWrap: 'wrap',
          alignContent: 'flex-start',
          gap: 4,
          zIndex: 1,
        }}
      >
        {APPS.map((app) => (
          <IconoApp key={app.path} app={app} onAbrir={abrir} abierta={abiertas.has(app.path)} />
        ))}
      </div>

      {ventanas.map((v) => (
        <Ventana
          key={v.id}
          ventana={v}
          areaRef={areaRef}
          activa={activaId === v.id}
          onFocus={() => activaId !== v.id && enfocar(v.id)}
          onClose={() => cerrar(v.id)}
          onMin={() => minimizar(v.id)}
          onMax={() => alternarMax(v.id)}
        >
          <ContenidoVentana path={v.path} />
        </Ventana>
      ))}
    </div>
    </EscritorioContext.Provider>
  );
};

export default Escritorio;
