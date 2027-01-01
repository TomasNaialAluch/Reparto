import { CANALES, SIN_VENDEDOR } from '../../utils/vendedores';
import './vendedores.css';

/** Filtros por vendedor y por canal, iguales para la lista de clientes y la de boletas. `filtro`: { vendedor, canal } ('' = todos). */
export default function FiltrosVenta({ filtro, onCambiar, vendedores, rotuloCanal = 'Canal' }) {
  return (
    <>
      <label>Vendedor
        <select className="vd-sel" value={filtro.vendedor} onChange={(e) => onCambiar({ ...filtro, vendedor: e.target.value })}>
          <option value="">Todos</option>
          {vendedores.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
          <option value={SIN_VENDEDOR}>Sin vendedor</option>
        </select>
      </label>
      <label>{rotuloCanal}
        <select className="vd-sel" value={filtro.canal} onChange={(e) => onCambiar({ ...filtro, canal: e.target.value })}>
          <option value="">Todos</option>
          {Object.entries(CANALES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </label>
    </>
  );
}
