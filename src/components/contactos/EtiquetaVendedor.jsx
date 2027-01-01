import { COLOR_SIN_VENDEDOR } from '../../utils/vendedores';
import './vendedores.css';

/** El vendedor de un cliente o de una venta: su color y su nombre. Sin vendedor, lo dice. */
export default function EtiquetaVendedor({ vendedor, titulo }) {
  return (
    <span className={`vd-etq${vendedor ? '' : ' vd-etq--sin'}`} title={titulo}>
      <span className="vd-punto" style={{ background: vendedor?.color || COLOR_SIN_VENDEDOR }} aria-hidden="true" />
      {vendedor?.nombre || 'Sin vendedor'}
    </span>
  );
}
