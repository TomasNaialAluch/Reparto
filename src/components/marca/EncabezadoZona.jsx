import LogoTrinidad from './LogoTrinidad';
import CampanaAvisos from '../avisos/CampanaAvisos';
import BotonBuscador from '../buscador/BotonBuscador';
import '../facturacion/facturacion.css';

/**
 * Barra de arriba de la estética nueva (azul noche, línea dorada, logo al centro).
 * Reemplaza a la Navbar vieja en las pantallas que ya se rediseñaron.
 * `textoBuscador`: la lupita lleva ese rótulo al lado (en el Inicio).
 * `children` va a la derecha, antes de la campana (por ejemplo, un fz-pill).
 */
export default function EncabezadoZona({ titulo, subtitulo, textoBuscador, children }) {
  return (
    <header className="fz-zona" role="banner">
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <div className="fz-zona__sub">{subtitulo}</div>}
      </div>
      <LogoTrinidad className="fz-zona__inicio" claseImagen="fz-zona__logo" />
      <div className="fz-zona__sp" />
      {children}
      <BotonBuscador texto={textoBuscador} />
      <CampanaAvisos />
    </header>
  );
}
