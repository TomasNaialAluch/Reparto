// Piezas para cualquier lista que pueda tener muchas filas: buscador, filtros y paginador.
// Van siempre juntas: una lista larga sin esto no se puede usar.
import { COLORES } from './colores';

const caja = {
  border: `1px solid ${COLORES.borde}`, borderRadius: 4, padding: '7px 10px', fontSize: '0.88rem',
  background: '#fff', color: COLORES.texto, minHeight: 36,
};

/** Cuadro de búsqueda. */
export const Buscador = ({ valor, onCambiar, placeholder = 'Buscar…', style }) => (
  <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 160, ...style }}>
    <input
      type="search"
      value={valor}
      onChange={(e) => onCambiar(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      style={{ ...caja, width: '100%' }}
    />
  </div>
);

/** Filtros de una sola elección, en chips: [{ clave, texto, cantidad? }]. */
export const FiltroChips = ({ opciones, valor, onCambiar }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
    {opciones.map((o) => (
      <button
        key={o.clave}
        type="button"
        className={`pedidos-chip${valor === o.clave ? ' on' : ''}`}
        onClick={() => onCambiar(o.clave)}
      >
        {o.texto}{o.cantidad != null ? ` (${o.cantidad})` : ''}
      </button>
    ))}
  </div>
);

/** Selector chico (período, orden…): [{ clave, texto }]. */
export const Selector = ({ opciones, valor, onCambiar, etiqueta }) => (
  <select
    aria-label={etiqueta}
    value={valor}
    onChange={(e) => onCambiar(e.target.value)}
    style={caja}
  >
    {opciones.map((o) => <option key={o.clave} value={o.clave}>{o.texto}</option>)}
  </select>
);

/** "31–60 de 1.240 · ‹ Anterior · Página 2 de 42 · Siguiente ›". `datos` es lo que devuelve paginar(). */
export const Paginador = ({ datos, onPagina, singular = 'resultado', plural = 'resultados' }) => {
  if (datos.total === 0) return null;
  const boton = (texto, destino, apagado) => (
    <button type="button" className="pedidos-chip" disabled={apagado} onClick={() => onPagina(destino)} style={apagado ? { opacity: 0.45, cursor: 'default' } : undefined}>
      {texto}
    </button>
  );
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10, fontSize: '0.82rem', color: COLORES.muted }}>
      <span>
        {datos.desde}–{datos.hasta} de {datos.total.toLocaleString('es-AR')} {datos.total === 1 ? singular : plural}
      </span>
      {datos.paginas > 1 && (
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {boton('‹ Anterior', datos.pagina - 1, datos.pagina <= 1)}
          <span>Página {datos.pagina} de {datos.paginas.toLocaleString('es-AR')}</span>
          {boton('Siguiente ›', datos.pagina + 1, datos.pagina >= datos.paginas)}
        </span>
      )}
    </div>
  );
};
