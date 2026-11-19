import React, { useEffect, useState } from 'react';
import { appPorPath } from './appsData';

const Reloj = () => {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <span style={{ fontSize: 12, fontWeight: 600, color: '#1d3442' }}>
      {ahora.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
    </span>
  );
};

const BarraTareas = ({ gestor }) => {
  const { ventanas, activaId, alternarDesdeBarra, minimizarTodas } = gestor;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 40, padding: '0 12px' }}>
      <button
        type="button"
        onClick={minimizarTodas}
        title="Mostrar escritorio"
        style={{
          background: 'rgba(255,255,255,0.55)',
          border: '1px solid rgba(29,52,66,0.25)',
          borderRadius: 8,
          padding: '4px 12px',
          fontSize: 12,
          fontWeight: 700,
          color: '#1d3442',
          cursor: 'pointer',
        }}
      >
        Escritorio
      </button>

      <div style={{ display: 'flex', gap: 6, flex: 1, overflowX: 'auto' }}>
        {ventanas.map((v) => {
          const Icon = appPorPath(v.path)?.Icon;
          const activa = activaId === v.id && !v.minimizada;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => alternarDesdeBarra(v.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: activa ? 'white' : 'rgba(255,255,255,0.35)',
                border: `1px solid ${activa ? '#6A8899' : 'rgba(29,52,66,0.2)'}`,
                borderBottom: activa ? '3px solid #6A8899' : undefined,
                borderRadius: 8,
                padding: '4px 12px',
                fontSize: 12,
                fontWeight: 600,
                color: '#1d3442',
                cursor: 'pointer',
                opacity: v.minimizada ? 0.65 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              {Icon && <Icon size={14} />}
              {v.titulo}
            </button>
          );
        })}
      </div>

      <Reloj />
    </div>
  );
};

export default BarraTareas;
