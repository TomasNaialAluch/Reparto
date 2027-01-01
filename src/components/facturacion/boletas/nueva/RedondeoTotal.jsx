import { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '../../../../utils/money';
import { miles } from './formato';

const MODOS = [['', 'Sin redondear'], ['multiplo', 'Para arriba'], ['total', 'Elegir el total']];
const MULTIPLOS = ['10', '100', '500', '1000'];

/** Cómo se redondea el total. Las tres formas están a la vista, y abajo se ve de cuánto a cuánto queda. */
export default function RedondeoTotal({ redondeo, resultado, onRedondeo }) {
  const modo = redondeo?.modo || '';
  const valor = redondeo?.valor || '';
  // Aparte del valor: al escribir 1500 se pasa por 10 y 100, que también son botones, y no hay que borrar lo escrito.
  const [otro, setOtro] = useState(MULTIPLOS.includes(valor) ? '' : valor);
  const monto = resultado.items.find((i) => i.tipo === 'redondeo')?.monto || 0;
  // Al elegir una forma aparecen más cosas abajo: que no queden tapadas por la barra de guardar.
  const caja = useRef(null);
  const campoTotal = useRef(null);
  const antes = useRef(modo);
  useEffect(() => {
    if (antes.current !== modo) {
      caja.current?.scrollIntoView({ block: 'nearest' });
      if (modo === 'total') campoTotal.current?.focus({ preventScroll: true }); // solo al elegirlo, no al abrir una boleta ya redondeada
    }
    antes.current = modo;
  }, [modo]);
  const elegir = (m) => { setOtro(''); onRedondeo(m ? { modo: m, valor: m === 'multiplo' ? '1000' : '' } : null); };
  const cambiar = (v) => onRedondeo({ modo, valor: v });
  return (
    <div className="nb-red" ref={caja}>
      <div className="nb-lbl" id="nb-red-titulo">Redondear el total</div>
      <div className="nb-red-fila">
        <div className="nb-red-modos" role="radiogroup" aria-labelledby="nb-red-titulo">
          {MODOS.map(([id, texto]) => (
            <label key={id} className={`nb-red-modo${modo === id ? ' puesto' : ''}`}>
              <input type="radio" name="nb-redondeo" checked={modo === id} onChange={() => elegir(id)} />{texto}
            </label>
          ))}
        </div>
        {modo === 'multiplo' && (
          <div className="nb-red-valores" role="group" aria-label="De a cuánto">
            <span className="nb-red-txt">de a</span>
            {MULTIPLOS.map((m) => (
              <button key={m} type="button" className={`nb-chip${valor === m && !otro ? ' puesto' : ''}`} aria-pressed={valor === m && !otro} onClick={() => { setOtro(''); cambiar(m); }}>${miles(Number(m))}</button>
            ))}
            <label className="nb-red-campo"><span aria-hidden="true">$</span>
              <input inputMode="decimal" aria-label="Otro valor para redondear" placeholder="otro" value={otro} onChange={(e) => { setOtro(e.target.value); cambiar(e.target.value); }} />
            </label>
          </div>
        )}
        {modo === 'total' && (
          <label className="nb-red-campo nb-red-campo--total"><span aria-hidden="true">$</span>
            <input ref={campoTotal} inputMode="decimal" aria-label="Total que querés" placeholder="total que querés" value={valor} onChange={(e) => cambiar(e.target.value)} />
          </label>
        )}
      </div>
      {modo && valor && (
        <p className="nb-red-queda" role="status">
          {monto ? (
            <><span>{formatCurrency(resultado.total - monto)}</span> <span aria-label="queda en">→</span> <b>{formatCurrency(resultado.total)}</b>
              <span className="nb-red-dif">{monto > 0 ? '+' : '−'} {formatCurrency(Math.abs(monto))}</span></>
          ) : 'El total ya es justo, no cambia.'}
        </p>
      )}
    </div>
  );
}
