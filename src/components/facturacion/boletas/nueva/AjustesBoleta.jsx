import { ajusteNuevo } from '../../../../utils/ajustesBoleta';
import { formatCurrency } from '../../../../utils/money';

const ROTULOS = { descuento: 'Descuento', saldo: 'Saldo a favor', saldoAnterior: 'Saldo anterior', aumento: 'Aumento' };
const MULTIPLOS = ['10', '100', '500', '1000'];

/** Descuentos, saldo a favor, aumentos y redondeo del total. Todo es opcional. */
export default function AjustesBoleta({ ajustes, redondeo, resultado, onAjustes, onRedondeo }) {
  const cambiar = (id, c) => onAjustes(ajustes.map((a) => (a.id === id ? { ...a, ...c } : a)));
  const sumar = (tipo) => onAjustes([...ajustes, ajusteNuevo(tipo)]);
  const quitar = (id) => onAjustes(ajustes.filter((a) => a.id !== id));
  const rd = resultado.items.find((i) => i.tipo === 'redondeo');
  return (
    <section className="nb-ajustes" aria-label="Descuentos, aumentos y redondeo">
      <div className="nb-lbl">Descuentos, aumentos, saldos y redondeo <span className="nb-gris">(opcional)</span></div>
      <p className="nb-nota">Descuento, aumento y redondeo cambian el <b>precio de la venta</b> (y los podés dejar afuera al facturar). Saldo a favor y saldo anterior solo cambian <b>lo que paga hoy</b>: nunca van a la factura.</p>
      {ajustes.map((a) => (
        <div key={a.id} className="nb-ajuste">
          <select className="nb-in" aria-label="Tipo de ajuste" value={a.tipo} onChange={(e) => cambiar(a.id, { tipo: e.target.value })}>
            {Object.keys(ROTULOS).map((t) => <option key={t} value={t}>{ROTULOS[t]}</option>)}
          </select>
          <input className="nb-in nb-ajuste-motivo" aria-label="Motivo" placeholder="Motivo (ej. pago de más del viernes)" value={a.motivo} onChange={(e) => cambiar(a.id, { motivo: e.target.value })} />
          <input className="nb-in nb-ajuste-valor" inputMode="decimal" aria-label="Valor" placeholder="0" value={a.valor} onChange={(e) => cambiar(a.id, { valor: e.target.value })} />
          <select className="nb-in" aria-label="En pesos o en porcentaje" value={a.modo} onChange={(e) => cambiar(a.id, { modo: e.target.value })}>
            <option value="pesos">$</option><option value="porcentaje">%</option>
          </select>
          <button type="button" className="nb-quitar" aria-label="Quitar este ajuste" onClick={() => quitar(a.id)}>×</button>
        </div>
      ))}
      <div className="nb-ajustes-botones">
        {Object.keys(ROTULOS).map((t) => <button key={t} type="button" className="fz-btn fz-btn--sec" onClick={() => sumar(t)}>+ {ROTULOS[t]}</button>)}
      </div>

      <div className="nb-redondeo">
        <span className="nb-lbl">Redondear el total</span>
        <select className="nb-in" aria-label="Cómo redondear" value={redondeo?.modo || ''}
          onChange={(e) => onRedondeo(e.target.value ? { modo: e.target.value, valor: '' } : null)}>
          <option value="">No redondear</option>
          <option value="multiplo">Al múltiplo más cercano de…</option>
          <option value="total">Dejar el total en…</option>
        </select>
        {redondeo && (
          <input className="nb-in nb-ajuste-valor" inputMode="decimal" aria-label="Valor del redondeo" placeholder={redondeo.modo === 'total' ? 'total que querés' : '1000'}
            value={redondeo.valor} onChange={(e) => onRedondeo({ ...redondeo, valor: e.target.value })} />
        )}
        {redondeo?.modo === 'multiplo' && MULTIPLOS.map((m) => (
          <button key={m} type="button" className={`fz-btn ${redondeo.valor === m ? '' : 'fz-btn--sec'}`} onClick={() => onRedondeo({ ...redondeo, valor: m })}>${m}</button>
        ))}
        {rd && <span className="nb-gris">Ajuste por redondeo: {rd.monto > 0 ? '+' : '−'}{formatCurrency(Math.abs(rd.monto))}</span>}
      </div>
    </section>
  );
}
