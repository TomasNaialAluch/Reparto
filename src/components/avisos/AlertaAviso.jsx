// El cartel que aparece en cualquier página cuando entra algo. No se va solo.
import { useAvisos } from '../../contexts/avisosContext';
import FilaAviso from './FilaAviso';
import { useIrAPedidos } from './useIrAPedidos';
import './avisos.css';

const AlertaAviso = () => {
  const { avisos, alertas, cerrarAlertas } = useAvisos();
  const irAPedidos = useIrAPedidos();
  const visibles = avisos.filter((a) => a.estado === 'nueva' && alertas.includes(a.id));
  if (visibles.length === 0) return null;

  return (
    <div role="alert" className="avisos-alerta">
      <div className="avisos-titulo">
        <span>{visibles.length === 1 ? 'Entró algo nuevo' : `Entraron ${visibles.length} cosas nuevas`}</span>
        <button type="button" className="avisos-cerrar" onClick={cerrarAlertas}>Después</button>
      </div>
      {visibles.slice(0, 2).map((a) => <FilaAviso key={a.id} aviso={a} onAbrir={() => irAPedidos([a.id])} />)}
      {visibles.length > 2 && (
        <button type="button" className="avisos-ver-todos" onClick={() => irAPedidos([])}>Ver todas ›</button>
      )}
    </div>
  );
};

export default AlertaAviso;
