// La tira que aparece cuando entra algo. No se va sola, pero ocupa poco.
import { useLocation } from 'react-router-dom';
import { useAvisos } from '../../contexts/avisosContext';
import { useIrAPedidos } from './useIrAPedidos';
import './avisos.css';

const AlertaAviso = () => {
  const { avisos, alertas, cerrarAlertas } = useAvisos();
  const irAPedidos = useIrAPedidos();
  const { pathname } = useLocation();
  const visibles = avisos.filter((a) => a.estado === 'nueva' && alertas.includes(a.id));
  // En el inicio ya está el panel con lo mismo
  if (visibles.length === 0 || pathname === '/') return null;

  const uno = visibles.length === 1;
  return (
    <div role="alert" className="avisos-alerta">
      <button type="button" className="avisos-alerta-ir" onClick={() => irAPedidos(uno ? [visibles[0].id] : [])}>
        <strong>{uno ? 'Entró un mensaje nuevo' : `Entraron ${visibles.length} mensajes nuevos`}</strong>
        <span>{visibles[0].nombre}{uno ? '' : ' y más'} · Ver ›</span>
      </button>
      <button type="button" className="avisos-cerrar" onClick={cerrarAlertas}>Cerrar</button>
    </div>
  );
};

export default AlertaAviso;
