// La lista de lo que está sin resolver. La usan la campana y el panel del Home.
import { useAvisos } from '../../contexts/avisosContext';
import ControlesAvisos from './ControlesAvisos';
import FilaAviso from './FilaAviso';
import { useIrAPedidos } from './useIrAPedidos';
import './avisos.css';

const ListaAvisos = ({ maximo = 5, alAbrir }) => {
  const { avisos, loading, error } = useAvisos();
  const irAPedidos = useIrAPedidos();
  const abrir = (ids) => {
    alAbrir?.();
    irAPedidos(ids);
  };

  return (
    <div className="avisos-lista">
      {error && <div className="avisos-vacio" style={{ color: '#8b1c26' }}>No se pudieron cargar los avisos: {error}</div>}
      {!error && loading && <div className="avisos-vacio">Cargando…</div>}
      {!error && !loading && avisos.length === 0 && <div className="avisos-vacio">No hay nada sin resolver.</div>}
      {avisos.slice(0, maximo).map((a) => <FilaAviso key={a.id} aviso={a} onAbrir={() => abrir([a.id])} />)}
      {avisos.length > 0 && (
        <button type="button" className="avisos-ver-todos" onClick={() => abrir([])}>
          {avisos.length > maximo ? `Ver los ${avisos.length} en Pedidos` : 'Ver en Pedidos'} ›
        </button>
      )}
      <ControlesAvisos />
    </div>
  );
};

export default ListaAvisos;
