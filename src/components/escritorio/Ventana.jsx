import React, { useRef, useState } from 'react';

const MIN_W = 360;
const MIN_H = 240;

const botonCtl = (color) => ({
  width: 14,
  height: 14,
  borderRadius: '50%',
  border: 'none',
  background: color,
  padding: 0,
  cursor: 'pointer',
});

// Ventana flotante. La posición/tamaño viven acá (estado local) para que mover la
// ventana no vuelva a renderizar la página que contiene.
const Ventana = ({ ventana, areaRef, activa, onFocus, onClose, onMin, onMax, children }) => {
  const [rect, setRect] = useState(ventana.rect);
  const accion = useRef(null);

  const limites = () => {
    const a = areaRef.current?.getBoundingClientRect();
    return { w: a?.width ?? 1200, h: a?.height ?? 700 };
  };

  const iniciar = (tipo) => (e) => {
    if (ventana.maximizada) return;
    if (e.target.closest('[data-ctl]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    accion.current = { tipo, x0: e.clientX, y0: e.clientY, rect0: rect };
  };

  const mover = (e) => {
    const a = accion.current;
    if (!a) return;
    const dx = e.clientX - a.x0;
    const dy = e.clientY - a.y0;
    const { w, h } = limites();
    if (a.tipo === 'mover') {
      setRect({
        ...a.rect0,
        x: Math.min(w - 120, Math.max(120 - a.rect0.w, a.rect0.x + dx)),
        y: Math.min(h - 40, Math.max(0, a.rect0.y + dy)),
      });
    } else {
      setRect({
        ...a.rect0,
        w: Math.max(MIN_W, Math.min(w - a.rect0.x, a.rect0.w + dx)),
        h: Math.max(MIN_H, Math.min(h - a.rect0.y, a.rect0.h + dy)),
      });
    }
  };

  const soltar = () => {
    accion.current = null;
  };

  const estilo = ventana.maximizada
    ? { left: 0, top: 0, width: '100%', height: '100%', borderRadius: 0 }
    : { left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: 12 };

  return (
    <div
      onPointerDownCapture={onFocus}
      style={{
        position: 'absolute',
        display: ventana.minimizada ? 'none' : 'flex',
        flexDirection: 'column',
        zIndex: ventana.z,
        background: '#F5F7F9',
        border: `1px solid ${activa ? '#6A8899' : 'rgba(106,136,153,0.45)'}`,
        boxShadow: activa ? '0 14px 44px rgba(10,30,50,0.45)' : '0 6px 22px rgba(10,30,50,0.28)',
        overflow: 'hidden',
        ...estilo,
      }}
    >
      <div
        onPointerDown={iniciar('mover')}
        onPointerMove={mover}
        onPointerUp={soltar}
        onDoubleClick={(e) => !e.target.closest('[data-ctl]') && onMax()}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '8px 12px',
          background: activa ? '#A9D6E5' : '#cfe3ea',
          color: '#1d3442',
          cursor: ventana.maximizada ? 'default' : 'move',
          userSelect: 'none',
          touchAction: 'none',
          flexShrink: 0,
        }}
      >
        <div data-ctl style={{ display: 'flex', gap: 7 }}>
          <button type="button" aria-label="Cerrar" title="Cerrar" onClick={onClose} style={botonCtl('#ff5f57')} />
          <button type="button" aria-label="Minimizar" title="Minimizar" onClick={onMin} style={botonCtl('#ffbd2e')} />
          <button
            type="button"
            aria-label={ventana.maximizada ? 'Restaurar' : 'Maximizar'}
            title={ventana.maximizada ? 'Restaurar' : 'Maximizar'}
            onClick={onMax}
            style={botonCtl('#28ca42')}
          />
        </div>
        <div style={{ flex: 1, textAlign: 'center', fontSize: 13, fontWeight: 700, letterSpacing: '0.01em' }}>
          {ventana.titulo}
        </div>
        <div style={{ width: 56 }} />
      </div>

      {/* El transform crea un contenedor para los elementos fixed de la página (FABs, barras) */}
      <div style={{ flex: 1, overflow: 'auto', position: 'relative', transform: 'translateZ(0)', background: '#F5F7F9' }}>
        {children}
      </div>

      {!ventana.maximizada && (
        <div
          onPointerDown={iniciar('resize')}
          onPointerMove={mover}
          onPointerUp={soltar}
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 18,
            height: 18,
            cursor: 'nwse-resize',
            touchAction: 'none',
            background: 'linear-gradient(-45deg, transparent 45%, #6A8899 45%, #6A8899 55%, transparent 55%)',
          }}
        />
      )}
    </div>
  );
};

export default Ventana;
