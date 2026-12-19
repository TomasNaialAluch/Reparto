// La tecla del Inicio: botón de goma con el ícono grande y el nombre abajo, por fuera.
import { Link } from 'react-router-dom';

const Candado = () => (
  <span className="home-tecla-candado" role="img" aria-label="Hay que iniciar sesión">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3H9Z" />
    </svg>
  </span>
);

/** `soloVista`: se dibuja igual pero sin link ni botón (para el editor, donde se arrastra). */
const Tecla = ({ Icon, label, to, onClick, abierta, controla, candado, soloVista }) => {
  const contenido = (
    <>
      <span className="home-tecla-boton">
        <span className="home-tecla-icono" aria-hidden="true"><Icon size={52} /></span>
        {candado && <Candado />}
        {onClick && <span className="home-tecla-mas" aria-hidden="true">{abierta ? '−' : '+'}</span>}
      </span>
      <span className="home-tecla-nombre">{label}</span>
    </>
  );
  if (soloVista) return <div className="home-tecla">{contenido}</div>;
  return to ? (
    <Link to={to} className="home-tecla">{contenido}</Link>
  ) : (
    <button type="button" className="home-tecla" onClick={onClick} aria-expanded={abierta} aria-controls={controla}>
      {contenido}
    </button>
  );
};

export default Tecla;
