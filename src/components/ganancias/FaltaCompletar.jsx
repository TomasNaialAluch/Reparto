// Las boletas que no entran en la cuenta y qué les falta. El costo de un corte se carga acá mismo; los kilos, en la boleta.
import { useState } from 'react';
import { guardarCosto } from '../../acciones/costos';
import { leerPrecio } from '../../utils/datosFiscales';
import { paginar } from '../../utils/paginar';
import { formatCurrency } from '../../utils/money';
import { Paginador } from '../pedidos/ListaControles';

const POR_PAGINA = 10;

function CostoDeCorte({ corte, desde, onGuardado }) {
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const guardar = async (e) => {
    e.preventDefault();
    setOcupado(true); setError('');
    try { await guardarCosto({ clave: corte.clave, nombre: corte.nombre, precioKg: leerPrecio(texto), desde }); onGuardado(); } catch (x) { console.error(x); setError(x.message); setOcupado(false); }
  };
  return (
    <form onSubmit={guardar}>
      <strong>{corte.nombre}</strong>
      <input className="fz-input" style={{ minWidth: 130, width: 130 }} inputMode="decimal" placeholder="$ por kg" aria-label={`Costo por kg de ${corte.nombre}`} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <button type="submit" className="fz-btn" disabled={ocupado || !texto.trim()}>Guardar costo</button>
      <span className="fz-suave">{corte.boletas} {corte.boletas === 1 ? 'boleta lo espera' : 'boletas lo esperan'}</span>
      {error && <span role="alert" className="gn-menos">{error}</span>}
    </form>
  );
}

export default function FaltaCompletar({ cuenta, desde, onGuardado }) {
  const [abierto, setAbierto] = useState(false);
  const [pagina, setPagina] = useState(1);
  const { sinSumar, faltaCosto } = cuenta;
  if (!sinSumar.length) return null;
  const pag = paginar(sinSumar, pagina, POR_PAGINA);
  const costos = paginar(faltaCosto, 1, POR_PAGINA);
  return (
    <section className="gn-falta" aria-label="Boletas sin sumar">
      <div className="fz-barra" style={{ margin: 0 }}>
        <span><b>{sinSumar.length === 1 ? '1 boleta no está sumada' : `${sinSumar.length} boletas no están sumadas`}</b> ({formatCurrency(sinSumar.reduce((s, b) => s + b.total, 0))} en ventas): {sinSumar.length === 1 ? 'le faltan' : 'les faltan'} los kilos o el costo de algún corte.</span>
        <span className="fz-zona__sp" />
        <button type="button" className="fz-btn fz-btn--sec" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>{abierto ? 'Ocultar' : 'Completar'}</button>
      </div>
      {abierto && (
        <>
          {faltaCosto.length > 0 && (
            <div className="gn-costos">
              <span>No hay ninguna compra de estos cortes con precio. Escribí cuánto te cuesta el kilo:</span>
              {costos.items.map((c) => <CostoDeCorte key={c.clave} corte={c} desde={desde} onGuardado={onGuardado} />)}
              {faltaCosto.length > POR_PAGINA && <span className="fz-suave">Y {faltaCosto.length - POR_PAGINA} más, que aparecen a medida que los completás.</span>}
            </div>
          )}
          <table className="fz-tabla">
            <thead><tr><th scope="col">Fecha</th><th scope="col">Cliente</th><th scope="col" className="gn-n">Total</th><th scope="col">Qué le falta</th></tr></thead>
            <tbody>{pag.items.map((b) => (
              <tr key={b.id}><td>{b.fecha.split('-').reverse().join('/')}</td><td><strong>{b.cliente}</strong></td><td className="gn-n">{formatCurrency(b.total)}</td>
                <td>{b.falta === 'kilos' ? 'Los kilos: se cargan en Facturación, en la boleta' : `El costo de ${b.cortes.join(', ')}`}</td></tr>
            ))}</tbody>
          </table>
          <Paginador datos={pag} onPagina={setPagina} singular="boleta" plural="boletas" />
        </>
      )}
    </section>
  );
}
