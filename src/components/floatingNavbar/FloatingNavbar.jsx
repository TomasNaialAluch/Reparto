import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { NAV_ITEMS } from '../../config/navItems';
import { NAV_CONTEXTUAL } from '../../config/navContextual';
import { useActiveRoute } from './useActiveRoute';
import { useAcceso } from '../../contexts/FirebaseContext';
import { puedeVerRuta } from '../../utils/permisosRutas';
import './FloatingNavbar.css';

// Secciones de primer nivel (con path propio) van en el panel.
const TOP_LEVEL_ITEMS = NAV_ITEMS.filter((item) => !!item.path && !item.soloInicio);

// Home ya muestra las secciones como tarjetas — la barra ahí es redundante.
const HIDDEN_ON = ['/', '/home-ai'];
// Facturación es un lugar serio, sin distracciones: ahí no va la barra (tiene su logo para volver al Inicio).
// Operario y chofer: pantallas simples para el celular, sin otros botones que confundan.
const HIDDEN_PREFIX = ['/facturacion', '/celu', '/operario', '/chofer'];

const BackIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M19 12H5" /><path d="m11 18-6-6 6-6" />
  </svg>
);
const HomeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 9.5 12 3l9 6.5" /><path d="M5 10v10a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V10" />
  </svg>
);
const ChevronIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m6 15 6-6 6 6" />
  </svg>
);

/**
 * Barra flotante "cápsula con panel": chica en reposo (atrás, inicio y la
 * sección actual). Al acercar el mouse al botón de menú (o tocarlo en el celular) se abre un
 * panel hacia arriba con todos los destinos. En páginas con tabs propios
 * (NAV_CONTEXTUAL) el panel suma primero esas pestañas.
 */
const FloatingNavbar = () => {
  const acceso = useAcceso();
  const visibles = TOP_LEVEL_ITEMS.filter((item) => !acceso.listo || puedeVerRuta(item.path, acceso));
  const { pathname, isItemActive, isContextualItemActive } = useActiveRoute();
  const navigate = useNavigate();
  const contextual = NAV_CONTEXTUAL[pathname];
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const hoverOpened = useRef(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (HIDDEN_ON.includes(pathname) || HIDDEN_PREFIX.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  const activeGlobal = visibles.find((item) => isItemActive(item));
  const activeTab = contextual
    ? contextual.items.find((it) => isContextualItemActive(it, contextual.paramKey, contextual.defaultKey))
    : null;
  const currentLabel = activeTab
    ? `${activeGlobal ? activeGlobal.label : 'Sección'} · ${activeTab.label}`
    : (activeGlobal ? activeGlobal.label : 'Menú');
  const CurrentIcon = activeGlobal ? activeGlobal.Icon : null;

  const renderGlobal = (item, i) => {
    const active = isItemActive(item);
    return (
      <Link
        key={item.path}
        to={item.path}
        style={{ '--i': i }}
        className={`fnb-tile${active ? ' active' : ''}`}
        aria-current={active ? 'page' : undefined}
        onClick={() => setOpen(false)}
      >
        <item.Icon size={22} />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <nav
      ref={ref}
      className={`fnb${open ? ' fnb-open' : ''}`}
      onMouseLeave={() => {
        if (hoverOpened.current) { hoverOpened.current = false; setOpen(false); }
      }}
      aria-label="Navegación principal"
    >
      <div className="fnb-panel" id="fnb-panel" aria-hidden={!open}><div className="fnb-panel-inner">
        {contextual && (
          <>
            <div className="fnb-group-title">En esta sección</div>
            <div className="fnb-grid">
              {contextual.items.map((item, i) => {
                const active = isContextualItemActive(item, contextual.paramKey, contextual.defaultKey);
                return (
                  <Link
                    key={item.key}
                    style={{ '--i': i }}
                    to={`${pathname}?${contextual.paramKey}=${item.key}`}
                    className={`fnb-tile${active ? ' active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                  >
                    <item.Icon size={22} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="fnb-group-title">Ir a otra sección</div>
          </>
        )}
        <div className="fnb-grid">{visibles.map(renderGlobal)}</div>
      </div></div>

      <div className="fnb-row">
        <button type="button" className="fnb-btn" aria-label="Volver atrás" onClick={() => navigate(-1)}>
          <BackIcon />
        </button>
        <Link to="/" className="fnb-btn" aria-label="Ir al inicio">
          <HomeIcon />
        </Link>
        <button
          type="button"
          className="fnb-now"
          aria-expanded={open}
          aria-controls="fnb-panel"
          onMouseEnter={(e) => {
            if (e.nativeEvent.pointerType === 'touch') return;
            if (!open) { hoverOpened.current = true; setOpen(true); }
          }}
          onClick={() => {
            if (hoverOpened.current) { hoverOpened.current = false; return; }
            setOpen((o) => !o);
          }}
        >
          {CurrentIcon && <CurrentIcon size={18} />}
          <span className="fnb-now-label">{currentLabel}</span>
          <span className="fnb-chev"><ChevronIcon /></span>
        </button>
      </div>
    </nav>
  );
};

export default FloatingNavbar;
