// El cartel que aparece en cualquier página cuando entra algo. No se va solo.
import { useLocation } from 'react-router-dom';
import { useAvisos } from '../../contexts/avisosContext';
import FilaAviso from './FilaAviso';
import { useIrAPedidos } from './useIrAPedidos';
import './avisos.css';

const AlertaAviso = () => {
  const { avisos, alertas, cerrarAlertas } = useAvisos();
  const irAPedidos = useIrAPedidos();
  const { pathname } = useLocation();
  const visibles = avisos.filter((a) => a.estado === 'nueva' && alertas.includes(a.id));
  // En el inicio ya está el panel con lo mismo
  if (visibles.length === 0 || pathname === '/') return null;

  return (
    <div role="alert" className="avisos-alerta">
      <div className="avisos-titulo">
        <span>{visibles.length === 1 ? 'Entró un mensaje nuevo' : `Entraron ${visibles.length} mensajes nuevos`}</span>
        <button type="button" className="avisos-cerrar" onClick={cerrarAlertas}>Cerrar</button>
      </div>
      {visibles.slice(0, 1).map((a) => <FilaAviso key={a.id} aviso={a} onAbrir={() => irAPedidos([a.id])} />)}
      {visibles.length > 1 && (
        <button type="button" className="avisos-ver-todos" onClick={() => irAPedidos([])}>Ver todas ›</button>
      )}
    </div>
  );
};

export default AlertaAviso;
