import { formatCurrency } from '../../../../utils/money';
import { fechaCorta, miles } from './formato';

/** La boleta "en papel", armándose mientras se carga. */
export default function VistaPreviaBoleta({ cliente, fecha, renglones, calculo, nombreDe }) {
  return (
    <aside className="nb-der" aria-label="Así queda la boleta">
      <div className="nb-lbl">Así queda la boleta</div>
      <div className="nb-papel">
        <div className="nb-papel-cab">
          <div><b>Boleta de venta</b><div className="nb-gris">{cliente ? cliente.nombre : 'Falta el cliente'} · {fechaCorta(fecha)}</div></div>
          <span className="nb-mono nb-gris">N° —</span>
        </div>
        {renglones.length === 0 && <div className="nb-gris nb-papel-fila">Todavía sin productos</div>}
        {renglones.map((r, i) => {
          const c = calculo.renglones[i];
          const sinPrecio = !(c.precioKg > 0);
          return (
            <div key={r.productoId} className={`nb-papel-fila${sinPrecio ? ' falta' : ''}`}>
              <span>{nombreDe(r.productoId)} · {c.kg ? `${miles(c.kg)} kg` : '— kg'} × {sinPrecio ? 'falta precio' : `$${miles(c.precioKg)}`}</span>
              <span className="nb-mono">{c.subtotal ? miles(c.subtotal) : '—'}</span>
            </div>
          );
        })}
        {renglones.length > 0 && <div className="nb-gris nb-papel-fila">{miles(calculo.kg)} kg en {renglones.length} {renglones.length === 1 ? 'producto' : 'productos'}</div>}
        <div className="nb-papel-total"><span>Total</span><span className="nb-mono">{formatCurrency(calculo.total)}</span></div>
      </div>
      <p className="nb-nota">Es un comprobante interno: todavía <b>no es factura</b>. Queda en la lista como <b>Sin facturar</b> hasta que la factures.</p>
    </aside>
  );
}
