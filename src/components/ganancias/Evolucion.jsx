// Cómo viene: los últimos períodos en barras. Trae más datos, así que se pide recién al abrirlo.
import { useState } from 'react';
import { formatCurrency } from '../../utils/money';

const ALTO = 170;
const millones = (n) => `$ ${(n / 1e6).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} M`;
const corto = (n) => (Math.abs(n) >= 1e5 ? millones(n) : formatCurrency(n).replace(/,00$/, ''));

export default function Evolucion({ periodos, actual, nombreDe, colorDe, onElegir }) {
  const [mira, setMira] = useState(null);
  const ids = [...new Set(periodos.flatMap((p) => p.cuenta.filas.filter((f) => f.total).map((f) => f.id)))];
  const altoDe = (p) => p.cuenta.filas.reduce((s, f) => s + Math.max(0, f.total), 0);
  const tope = Math.max(1, ...periodos.map(altoDe));
  const detalle = (p) => `${p.texto}: ${ids.map((id) => `${nombreDe(id)} ${formatCurrency(p.cuenta.filas.find((f) => f.id === id)?.total || 0)}`).join(' · ')}`;
  return (
    <>
      <div className="gn-leyenda">{ids.map((id) => <span key={id}><span className="vd-punto" style={{ background: colorDe(id) }} aria-hidden="true" />{nombreDe(id)}</span>)}</div>
      <div className="gn-graf">
        {periodos.map((p) => (
          <button key={p.desde} type="button" className="gn-col" aria-pressed={p.desde === actual} aria-label={`Ver ${detalle(p)}`}
            onMouseEnter={() => setMira(p)} onFocus={() => setMira(p)} onMouseLeave={() => setMira(null)} onBlur={() => setMira(null)} onClick={() => onElegir(p)}>
            <span className="gn-col__v">{corto(p.cuenta.total)}</span>
            {[...ids].reverse().map((id) => { const n = p.cuenta.filas.find((f) => f.id === id)?.total || 0; return n > 0 && <i key={id} style={{ height: Math.max(2, (n / tope) * ALTO), background: colorDe(id) }} />; })}
          </button>
        ))}
      </div>
      <div className="gn-ejes" aria-hidden="true">{periodos.map((p) => <span key={p.desde}>{p.corto}</span>)}</div>
      <p className="gn-tip">{mira ? detalle(mira) : 'Pasá por una barra para ver el detalle, o tocala para abrirla.'}</p>
    </>
  );
}
