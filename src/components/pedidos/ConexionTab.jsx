// Estado del bot: lo que el equipo necesita saber. La app no puede consultar a Meta, así que
// muestra cuándo entró el último mensaje, que es la señal real de que está atendiendo.
import { haceCuanto } from '../../utils/avisos';
import { tarjeta } from './estilos';

const ConexionTab = ({ ultimo }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    <div style={{ ...tarjeta }}>
      <div style={{ fontWeight: 800, color: '#333', marginBottom: 4 }}>Último mensaje que anotó el bot</div>
      <div style={{ fontSize: '0.95rem', color: '#3a5060' }}>
        {ultimo ? haceCuanto(ultimo) : 'Todavía no entró nada.'}
      </div>
    </div>
    <div style={{ ...tarjeta, fontSize: '0.88rem', color: '#495057' }}>
      El bot atiende el chat de la web y el WhatsApp del negocio. Lo que anota aparece en <strong>Entrantes</strong>.
      Lo que contesta solo se carga en <strong>Lo que contesta el bot</strong>.
    </div>
  </div>
);

export default ConexionTab;
