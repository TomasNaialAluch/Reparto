import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import TableroScene from '../components/tablero/TableroScene';
import useTableroLayout from '../components/tablero/useTableroLayout';
import { claveItem } from '../components/tablero/tableroUtils';
import { IconSparkles } from '../components/gestionSemanal/icons';
import { NAV_ITEMS } from '../config/navItems';

const ITEMS = [
  ...NAV_ITEMS.map((it, i) => ({ ...it, k: claveItem(it, i) })),
  { k: 'home-ai', path: '/home-ai', label: 'Home AI', desc: 'Asistente inteligente', Icon: IconSparkles },
];
const KEYS = ITEMS.map((i) => i.k);

const HomeTablero = () => {
  const navigate = useNavigate();
  const { positions, grupos, mover, setTitulo, reset } = useTableroLayout(KEYS);
  const items = useMemo(() => ITEMS, []);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#02060c', fontFamily: "'Montserrat', sans-serif" }}>
      <TableroScene
        items={items}
        positions={positions}
        grupos={grupos}
        mover={mover}
        setTitulo={setTitulo}
        onIr={(path) => navigate(path)}
      />

      <div style={{ position: 'absolute', top: 24, left: 32, pointerEvents: 'none', color: 'white' }}>
        <div style={{ fontSize: '0.65rem', fontWeight: 600, letterSpacing: '0.2em', opacity: 0.5, textTransform: 'uppercase' }}>
          Panel de control
        </div>
        <div style={{ fontSize: '1.8rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Mi Reparto</div>
      </div>

      <div style={{ position: 'absolute', bottom: 22, left: 0, right: 0, textAlign: 'center', pointerEvents: 'none', color: 'rgba(255,255,255,0.45)', fontSize: '0.72rem' }}>
        Tocá una ficha para entrar · Arrastralas para moverlas · Juntá 3 o más para armar un grupo
      </div>

      <button
        type="button"
        onClick={reset}
        style={{ position: 'absolute', top: 28, right: 32, background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 10, padding: '6px 14px', fontSize: '0.72rem', cursor: 'pointer' }}
      >
        Restablecer tablero
      </button>
    </div>
  );
};

export default HomeTablero;
