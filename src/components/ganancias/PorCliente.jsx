import { useMemo, useState } from 'react';
import { filtrarPorTexto, paginar } from '../../utils/paginar';
import { CANALES, coincideVenta } from '../../utils/vendedores';
import { formatCurrency } from '../../utils/money';
import { Paginador } from '../pedidos/ListaControles';
import EtiquetaVendedor from '../contactos/EtiquetaVendedor';
import FiltrosVenta from '../contactos/FiltrosVenta';

const POR_PAGINA = 20;

/** Lo que dejó cada cliente en el período, de mayor a menor. */
export default function PorCliente({ clientes, vendedores, vendedorDe }) {
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState({ vendedor: '', canal: '' });
  const [pagina, setPagina] = useState(1);
  const filas = useMemo(() => filtrarPorTexto(clientes.filter((c) => coincideVenta(c, filtro)), busqueda, (c) => c.cliente), [clientes, filtro, busqueda]);
  const pag = paginar(filas, pagina, POR_PAGINA);
  return (
    <>
      <div className="vd-filtros">
        <input className="fz-input" type="search" aria-label="Buscar cliente" placeholder="Buscar cliente" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }} />
        <FiltrosVenta filtro={filtro} onCambiar={(f) => { setFiltro(f); setPagina(1); }} vendedores={vendedores} />
      </div>
      {!filas.length ? <div className="fz-vacio">No hay clientes para mostrar.</div> : (
        <table className="fz-tabla">
          <thead><tr><th scope="col">Cliente</th><th scope="col">Vendedor</th><th scope="col">Canal</th><th scope="col" className="gn-n">Kilos</th><th scope="col" className="gn-n">Vendido</th><th scope="col" className="gn-n">Ganancia</th></tr></thead>
          <tbody>{pag.items.map((c) => (
            <tr key={c.clave}><td><strong>{c.cliente}</strong></td><td><EtiquetaVendedor vendedor={vendedorDe(c.vendedorId)} /></td><td>{CANALES[c.canal]}</td>
              <td className="gn-n">{c.kg.toLocaleString('es-AR')}</td><td className="gn-n">{formatCurrency(c.ventas)}</td><td className={`gn-n${c.ganancia < 0 ? ' gn-menos' : ''}`}><strong>{formatCurrency(c.ganancia)}</strong></td></tr>
          ))}</tbody>
        </table>
      )}
      <Paginador datos={pag} onPagina={setPagina} singular="cliente" plural="clientes" />
    </>
  );
}
