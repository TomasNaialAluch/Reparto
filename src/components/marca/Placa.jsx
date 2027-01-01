import LogoTrinidad from './LogoTrinidad';
import './placa.css';

/** Cartel a pantalla completa con la barra azul noche y el logo: ingreso, cargando, sin permiso, avisos de una sola cosa.
 *  Letra y botones grandes, porque también se ve en el celular. No usa enlaces: sirve fuera del Router. */
export default function Placa({ children, ancho = 440 }) {
  return (
    <div className="placa">
      <div className="placa__caja" style={{ maxWidth: ancho }}>
        <div className="placa__cab"><LogoTrinidad alInicio={false} claseImagen="placa__logo" /></div>
        <div className="placa__cuerpo">{children}</div>
      </div>
    </div>
  );
}
