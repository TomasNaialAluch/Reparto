// Escritorio: barra oscura de arriba, de la misma familia que Facturación pero en clave tecnológica
// (línea verde de WhatsApp en vez de dorado, números en letra de terminal y el estado real del bot).
import logo from '../../assets/facturacion/logo-trinidad-blanco.png';
import { haceCuanto } from '../../utils/avisos';
import { ChipWhatsApp } from './EstadoWhatsApp';

const PedidosBarra = ({ cerebro, estado, verificando, onIrAConexion }) => (
  <header className={`pedidos-barra${cerebro ? ' cerebro' : ''}`}>
    <div className="pedidos-barra-titulo">
      <h1>{cerebro ? 'PEDIDOS · Cerebro del bot' : 'PEDIDOS · Centro del bot'}</h1>
      <p>{cerebro
        ? 'Lo que configures acá es lo que el bot les contesta a los clientes.'
        : 'WhatsApp, web y pedidos cargados a mano, en un solo lugar.'}</p>
    </div>
    <img className="pedidos-barra-logo" src={logo} alt="Frigorífico La Trinidad" />
    <div className="pedidos-barra-chips">
      <ChipWhatsApp estado={estado} verificando={verificando} onClick={onIrAConexion} />
      {estado?.calidad && <span className="pedidos-tchip">Calidad <span className="pedidos-mono verde">{estado.calidad.toUpperCase()}</span></span>}
      <span className="pedidos-tchip">
        Último mensaje <span className="pedidos-mono verde">{estado?.ultimoMensaje ? haceCuanto(new Date(estado.ultimoMensaje).getTime()) : '—'}</span>
      </span>
    </div>
  </header>
);

export default PedidosBarra;
