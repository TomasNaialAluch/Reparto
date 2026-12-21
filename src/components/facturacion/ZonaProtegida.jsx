import { Link } from 'react-router-dom';
import CampanaAvisos from '../avisos/CampanaAvisos';
import logo from '../../assets/facturacion/logo-trinidad-blanco.png';
import { auth } from '../../firebase/config';

const hora = () => new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

/** Encabezado propio de Facturación: avisa que es una zona crítica (lo emitido tiene valor legal). */
export default function ZonaProtegida({ ambiente = 'Comprobantes internos', puntoDeVenta = '0001' }) {
  const usuario = auth.currentUser?.displayName || auth.currentUser?.email || 'Sesión iniciada';
  return (
    <header className="fz-zona" role="banner">
      <span className="fz-candado" aria-hidden="true" />
      <div>
        <h1>FACTURACIÓN · Zona protegida</h1>
        <div className="fz-zona__sub">Lo que se emite acá tiene valor legal y no se puede borrar, solo anular.</div>
      </div>
      <Link className="fz-zona__inicio" to="/" aria-label="Ir al inicio" title="Ir al inicio">
        <img className="fz-zona__logo" src={logo} alt="Frigorífico La Trinidad" />
      </Link>
      <div className="fz-zona__sp" />
      <span className="fz-pill">Punto de venta {puntoDeVenta}</span>
      <span className="fz-pill">{ambiente}</span>
      <span className="fz-pill">{usuario} · {hora()}</span>
      <CampanaAvisos />
    </header>
  );
}
