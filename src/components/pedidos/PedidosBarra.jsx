// Escritorio: barra oscura de arriba, de la misma familia que Facturación pero en clave tecnológica
// (línea verde de WhatsApp en vez de dorado, números en letra de terminal y el estado real del bot).
import { Link } from 'react-router-dom';
import logo from '../../assets/facturacion/logo-trinidad-blanco.png';
import { haceCuanto } from '../../utils/avisos';
import { ChipWhatsApp } from './EstadoWhatsApp';
import CampanaAvisos from '../avisos/CampanaAvisos';

const PedidosBarra = ({ cerebro, estado, verificando, onIrAConexion }) => (
  <header className={`pedidos-barra${cerebro ? ' cerebro' : ''}`}>
    <div className="pedidos-barra-titulo">
      <h1>{cerebro ? 'BOT DE WHATSAPP · Lo que sale' : 'PEDIDOS · Lo que entra'}</h1>
      <p>{cerebro
        ? 'Precios, respuestas y mensajes que el bot les manda a los clientes.'
        : 'Pedidos y respuestas de los clientes: WhatsApp, web y cargados a mano.'}</p>
    </div>
    <Link className="pedidos-barra-inicio" to="/" aria-label="Ir al inicio" title="Ir al inicio">
      <img className="pedidos-barra-logo" src={logo} alt="Frigorífico La Trinidad" />
    </Link>
    <div className="pedidos-barra-chips">
      <ChipWhatsApp estado={estado} verificando={verificando} onClick={onIrAConexion} />
      {estado?.calidad && <span className="pedidos-tchip">Calidad <span className="pedidos-mono verde">{estado.calidad.toUpperCase()}</span></span>}
      <span className="pedidos-tchip">
        Último mensaje <span className="pedidos-mono verde">{estado?.ultimoMensaje ? haceCuanto(new Date(estado.ultimoMensaje).getTime()) : '—'}</span>
      </span>
    </div>
    <CampanaAvisos />
  </header>
);

export default PedidosBarra;
