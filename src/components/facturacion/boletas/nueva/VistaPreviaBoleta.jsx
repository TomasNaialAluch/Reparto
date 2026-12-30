import { formatCurrency } from '../../../../utils/money';
import { esDeCuenta, rotuloAjuste } from '../../../../utils/ajustesBoleta';
import { nombreVisible } from '../../../../utils/armadoBoleta';
import { fechaCorta, miles } from './formato';

/** La boleta "en papel", armándose mientras se carga. */
export default function VistaPreviaBoleta({ cliente, fecha, renglones, calculo, nombreDe, resultado }) {
  const productos = new Set(renglones.map((r) => r.productoId || nombreVisible(r))).size;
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
            <div key={i} className={`nb-papel-fila${sinPrecio ? ' falta' : ''}`}>
              <span>{nombreVisible(r, nombreDe) || 'Corte sin nombre'} · {c.kg ? `${miles(c.kg)} kg` : '— kg'} × {sinPrecio ? 'falta precio' : `$${miles(c.precioKg)}`}</span>
              <span className="nb-mono">{c.subtotal ? miles(c.subtotal) : '—'}</span>
            </div>
          );
        })}
        {renglones.length > 0 && <div className="nb-gris nb-papel-fila">{miles(calculo.kg)} kg en {productos} {productos === 1 ? 'producto' : 'productos'}</div>}
        {resultado?.items.length > 0 && <div className="nb-papel-fila nb-papel-ajuste"><span>Subtotal</span><span className="nb-mono">{formatCurrency(calculo.total)}</span></div>}
        {(resultado?.items || []).filter((a) => !esDeCuenta(a)).map((a, i) => (
          <div key={i} className="nb-papel-fila nb-papel-ajuste"><span>{rotuloAjuste(a)}</span><span className="nb-mono">{a.monto < 0 ? '−' : '+'}{formatCurrency(Math.abs(a.monto))}</span></div>
        ))}
        {resultado?.items.some(esDeCuenta) ? (
          <>
            <div className="nb-papel-fila"><b>Total de la venta</b><span className="nb-mono">{formatCurrency(resultado.total)}</span></div>
            {resultado.items.filter(esDeCuenta).map((a, i) => (
              <div key={i} className="nb-papel-fila nb-papel-ajuste"><span>{rotuloAjuste(a)}</span><span className="nb-mono">{a.monto < 0 ? '−' : '+'}{formatCurrency(Math.abs(a.monto))}</span></div>
            ))}
            <div className="nb-papel-total"><span>Total a pagar</span><span className="nb-mono">{formatCurrency(resultado.aPagar)}</span></div>
          </>
        ) : <div className="nb-papel-total"><span>Total</span><span className="nb-mono">{formatCurrency(resultado ? resultado.total : calculo.total)}</span></div>}
      </div>
      <p className="nb-nota">Es un comprobante interno: todavía <b>no es factura</b>. Queda en la lista como <b>Sin facturar</b> hasta que la factures.</p>
    </aside>
  );
}
