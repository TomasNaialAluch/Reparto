// Escritorio: barra oscura de arriba, de la misma familia que Facturación pero en clave tecnológica
// (línea verde de WhatsApp en vez de dorado, números en letra de terminal y el estado real del bot).
import LogoTrinidad from '../marca/LogoTrinidad';
import { haceCuanto } from '../../utils/avisos';
import { ChipWhatsApp } from './EstadoWhatsApp';
import CampanaAvisos from '../avisos/CampanaAvisos';
import BotonBuscador from '../buscador/BotonBuscador';

const PedidosBarra = ({ cerebro, estado, verificando, onIrAConexion }) => (
  <header className={`pedidos-barra${cerebro ? ' cerebro' : ''}`}>
    <div className="pedidos-barra-titulo">
      <h1>{cerebro ? 'BOT DE WHATSAPP · Lo que sale' : 'PEDIDOS · Lo que entra'}</h1>
      <p>{cerebro
        ? 'Precios, respuestas y mensajes que el bot les manda a los clientes.'
        : 'Pedidos y respuestas de los clientes: WhatsApp, web y cargados a mano.'}</p>
    </div>
    <LogoTrinidad className="pedidos-barra-inicio" claseImagen="pedidos-barra-logo" />
    <div className="pedidos-barra-chips">
      <ChipWhatsApp estado={estado} verificando={verificando} onClick={onIrAConexion} />
      {estado?.calidad && <span className="pedidos-tchip">Calidad <span className="pedidos-mono verde">{estado.calidad.toUpperCase()}</span></span>}
      <span className="pedidos-tchip">
        Último mensaje <span className="pedidos-mono verde">{estado?.ultimoMensaje ? haceCuanto(new Date(estado.ultimoMensaje).getTime()) : '—'}</span>
      </span>
    </div>
    <BotonBuscador />
    <CampanaAvisos />
  </header>
);

export default PedidosBarra;
