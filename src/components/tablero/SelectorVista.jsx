import React from 'react';

const VISTAS = [
  { id: 'opciones', label: 'Opciones' },
  { id: 'tablero', label: 'Tablero' },
];

// Control segmentado fijo abajo del inicio (estilo NEWLOOK: fondo gris y pastilla blanca).
const SelectorVista = ({ vista, onCambiar }) => (
  <div
    role="group"
    aria-label="Cómo ver el inicio"
    style={{
      position: 'fixed',
      bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 1000,
      display: 'flex',
      gap: 2,
      padding: 4,
      borderRadius: 14,
      background: 'var(--color-slider-bg)',
      border: '1px solid var(--color-primary-border)',
      boxShadow: '0 6px 20px rgba(15, 24, 32, 0.25)',
      fontFamily: "'Montserrat', sans-serif",
    }}
  >
    {VISTAS.map(({ id, label }) => {
      const activa = vista === id;
      return (
        <button
          key={id}
          type="button"
          aria-pressed={activa}
          onClick={() => onCambiar(id)}
          style={{
            minWidth: 120,
            minHeight: 40,
            padding: '8px 18px',
            border: 'none',
            borderRadius: 10,
            cursor: 'pointer',
            fontSize: '0.85rem',
            fontWeight: 700,
            color: activa ? '#3a5060' : '#506878',
            background: activa ? 'var(--color-card-bg)' : 'transparent',
            boxShadow: activa ? '0 1px 4px rgba(0, 0, 0, 0.15)' : 'none',
          }}
        >
          {label}
        </button>
      );
    })}
  </div>
);

export default SelectorVista;
