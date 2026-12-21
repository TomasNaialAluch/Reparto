import { Link } from 'react-router-dom';
import logo from '../../assets/facturacion/logo-trinidad-blanco.png';

/**
 * Logo blanco de Frigorífico La Trinidad, que lleva al Inicio.
 * Es uno solo para todas las barras oscuras (Pedidos, Bot, Facturación): si cambia el logo o adónde lleva, se cambia acá.
 * `className` va en el enlace y `claseImagen` en la imagen, para que cada barra lo ubique y le dé el tamaño.
 */
export default function LogoTrinidad({ className = '', claseImagen = '', alInicio = true }) {
  const imagen = <img className={claseImagen} src={logo} alt="Frigorífico La Trinidad" />;
  if (!alInicio) return imagen;
  return (
    <Link className={className} to="/" aria-label="Ir al inicio" title="Ir al inicio">
      {imagen}
    </Link>
  );
}
