// Estilos compartidos de la sección Pedidos (mismos tokens que la página Hoy).

export const chip = (activo = false) => ({
  display: 'inline-flex', alignItems: 'center', gap: 6,
  padding: '6px 12px', borderRadius: 4, fontSize: '0.85rem', fontWeight: 600, minHeight: 34,
  border: `1px solid ${activo ? '#0f2336' : '#c9d3da'}`,
  background: activo ? '#0f2336' : '#fff',
  color: activo ? '#fff' : '#3a5060',
  cursor: 'pointer', transition: 'background .15s, transform .15s',
});

export const tarjeta = {
  background: '#fff',
  border: '1px solid #d3d9de',
  borderRadius: 4,
  padding: '10px 12px',
};

export const input = {
  padding: '6px 10px', borderRadius: 4, fontSize: '0.9rem', outline: 'none',
  border: '1px solid #d3d9de', background: '#fff',
};

export const etiqueta = (fondo, color) => ({
  display: 'inline-block', padding: '2px 8px', borderRadius: 3,
  fontSize: '0.72rem', fontWeight: 700, background: fondo, color,
});

export const ETIQUETAS = {
  ok: etiqueta('#dcfce7', '#166534'),
  aviso: etiqueta('#fef3c7', '#92400e'),
  error: etiqueta('#fee2e2', '#991b1b'),
  neutra: etiqueta('#e5e7eb', '#4b5563'),
};

export const aviso = {
  background: '#f6ecd6', border: '1px solid #e3c27a', color: '#6b4200',
  borderRadius: 4, padding: '10px 14px', fontSize: '0.88rem',
};
