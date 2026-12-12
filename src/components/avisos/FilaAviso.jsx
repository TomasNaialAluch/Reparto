import { haceCuanto } from '../../utils/avisos';
import { TIPOS_WEB } from '../../utils/pedidosWeb';

const FilaAviso = ({ aviso, onAbrir }) => {
  const tipo = TIPOS_WEB[aviso.tipo];
  const detalle = aviso.motivo || aviso.renglones.map((r) => r.texto).join(' · ');
  return (
    <button type="button" className={`avisos-fila avisos-${aviso.estado}`} style={{ borderLeftColor: tipo.acento }} onClick={onAbrir}>
      <span className="avisos-fila-arriba">
        <span className="avisos-pill" style={{ background: tipo.fondo, color: tipo.color }}>{tipo.texto}</span>
        {aviso.estado === 'nueva' && <span className="avisos-nuevo">NUEVO</span>}
        <span className="avisos-hace">{haceCuanto(aviso.momento)}</span>
      </span>
      <span className="avisos-nombre">{aviso.nombre}</span>
      {detalle && <span className="avisos-detalle">{detalle}</span>}
    </button>
  );
};

export default FilaAviso;
