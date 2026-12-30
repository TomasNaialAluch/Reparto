import { Link } from 'react-router-dom';
import logo from '../../assets/facturacion/logo-trinidad-blanco.png?url';
import { useCantidadNuevos } from '../../contexts/avisosContext';
import './LogoTrinidad.css';

/**
 * Logo blanco de Frigorífico La Trinidad, que lleva al Inicio. Uno solo para todas las barras oscuras.
 * Animaciones: al entrar se llena de dorado de abajo hacia arriba y vuelve a blanco; al pasar el mouse se llena de dorado;
 * si hay avisos sin ver, titila en dorado. (Con "reducir movimiento" del sistema, no se anima.)
 * `className` va en el enlace y `claseImagen` en la imagen, para que cada barra lo ubique y le dé el tamaño.
 */
export default function LogoTrinidad({ className = '', claseImagen = '', alInicio = true }) {
  const nuevos = useCantidadNuevos();
  const contenido = (
    <span className={`logo-trinidad${nuevos > 0 ? ' logo-trinidad--aviso' : ''}`}>
      <img className={claseImagen} src={logo} alt="Frigorífico La Trinidad" />
      <span className="logo-trinidad__oro" style={{ WebkitMaskImage: `url(${logo})`, maskImage: `url(${logo})` }} aria-hidden="true" />
    </span>
  );
  if (!alInicio) return contenido;
  return (
    <Link className={className} to="/" aria-label={nuevos > 0 ? `Ir al inicio (${nuevos} avisos sin ver)` : 'Ir al inicio'} title="Ir al inicio">
      {contenido}
    </Link>
  );
}
