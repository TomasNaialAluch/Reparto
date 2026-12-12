// El bloque de avisos del Home.
import { useAvisos } from '../../contexts/avisosContext';
import IconCampana from './IconCampana';
import ListaAvisos from './ListaAvisos';
import './avisos.css';

const PanelAvisos = () => {
  const { avisos } = useAvisos();
  const nuevas = avisos.filter((a) => a.estado === 'nueva').length;

  return (
    <section className={nuevas ? 'avisos-panel avisos-panel-nuevo' : 'avisos-panel'} aria-label="Avisos de pedidos">
      <div className="avisos-titulo">
        <IconCampana size={16} />
        <span>{avisos.length ? `Sin resolver (${avisos.length})` : 'Avisos'}</span>
        {nuevas > 0 && <span className="avisos-nuevo">{nuevas} sin ver</span>}
      </div>
      <ListaAvisos maximo={3} />
    </section>
  );
};

export default PanelAvisos;
