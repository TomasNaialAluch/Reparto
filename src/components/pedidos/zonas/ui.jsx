// Pieza chica de la página de zonas y recorridos.
export const Nota = ({ children, error }) => (
  <p role={error ? 'alert' : undefined} style={{ margin: '6px 0', fontSize: '0.8125rem', color: error ? '#991b1b' : '#566069' }}>{children}</p>
);

