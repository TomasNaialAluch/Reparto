// Escritorio: menú fijo a la izquierda con las secciones de la página.
// Pedidos (lo que entra) y Bot (lo que sale) son dos páginas: abajo hay un enlace a la otra.
import { Link } from 'react-router-dom';

const PedidosLateral = ({ pestanas, activa, onElegir, contadores = {}, onNuevo, etiquetaNuevo = 'Nuevo cliente', zona = 'entra' }) => {
  const boton = (p) => {
    const Icono = p.Icono;
    const on = activa === p.clave;
    return (
      <button
        key={p.clave}
        type="button"
        className={`pedidos-lat-item${on ? ' on' : ''}`}
        aria-current={on ? 'page' : undefined}
        onClick={() => onElegir(p.clave)}
      >
        <Icono size={16} />
        <span>{p.titulo}</span>
        {contadores[p.clave] > 0 && <span className="pedidos-lat-pill">{contadores[p.clave]}</span>}
      </button>
    );
  };
  return (
    <nav className={`pedidos-lateral${zona === 'sale' ? ' es-bot' : ''}`} aria-label={zona === 'sale' ? 'Secciones del bot' : 'Secciones de Pedidos'}>
      <div className="pedidos-lat-grupo">{zona === 'sale' ? 'Lo que sale' : 'Lo que entra'}</div>
      {pestanas.map(boton)}
      <button type="button" data-ir="pedidos-alta" className="pedidos-lat-nuevo" onClick={onNuevo}>+ {etiquetaNuevo}</button>
      <Link className="pedidos-lat-otra" to={zona === 'sale' ? '/pedidos' : '/bot'}>
        {zona === 'sale' ? '← Ir a Pedidos (lo que entra)' : 'Configurar el bot (lo que sale) →'}
      </Link>
    </nav>
  );
};

export default PedidosLateral;
