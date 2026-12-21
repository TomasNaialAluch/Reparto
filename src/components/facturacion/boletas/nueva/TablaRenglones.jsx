import { forwardRef, useImperativeHandle, useRef } from 'react';
import { formatCurrency } from '../../../../utils/money';
import { leerPrecio } from '../../../../utils/datosFiscales';

/** Renglones de la boleta: producto, kilos, precio por kg (de la ficha o escrito) y subtotal. */
const TablaRenglones = forwardRef(function TablaRenglones({ renglones, calculo, nombreDe, onCambiar, onQuitar }, ref) {
  const kilos = useRef({});
  // Desde afuera se puede pedir el foco en los kilos de un producto (al sumarlo).
  useImperativeHandle(ref, () => ({ enfocarKilos: (id) => kilos.current[id]?.focus() }), []);
  if (renglones.length === 0) return null;
  return (
    <table className="nb-tabla">
      <thead><tr><th scope="col">Producto</th><th scope="col" className="nb-num">Kilos</th><th scope="col" className="nb-num">$ por kg</th><th scope="col" className="nb-num">Subtotal</th><th scope="col"><span className="visually-hidden">Quitar</span></th></tr></thead>
      <tbody>
        {renglones.map((r, i) => {
          const nombre = nombreDe(r.productoId);
          const sinPrecio = !(leerPrecio(r.precioKg) > 0);
          const subtotal = calculo.renglones[i]?.subtotal;
          return (
            <tr key={r.productoId}>
              <td>
                <b>{nombre}</b>{' '}
                {r.deFicha
                  ? <span className="nb-tag nb-tag--ok">precio de su ficha</span>
                  : <span className="nb-tag nb-tag--falta">{sinPrecio ? 'sin precio en su ficha' : 'precio escrito a mano'}</span>}
              </td>
              <td className="nb-num">
                <input ref={(el) => { kilos.current[r.productoId] = el; }} className="nb-in" inputMode="decimal" aria-label={`Kilos de ${nombre}`}
                  value={r.kg} onChange={(e) => onCambiar(r.productoId, { kg: e.target.value })} />
              </td>
              <td className="nb-num">
                <input className={`nb-in${sinPrecio ? ' nb-in--falta' : ''}`} inputMode="decimal" aria-label={`Precio por kg de ${nombre}`}
                  placeholder="escribilo" value={r.precioKg} onChange={(e) => onCambiar(r.productoId, { precioKg: e.target.value, deFicha: false })} />
              </td>
              <td className="nb-num nb-sub">{subtotal ? formatCurrency(subtotal) : '—'}</td>
              <td><button type="button" className="nb-quitar" aria-label={`Quitar ${nombre}`} onClick={() => onQuitar(r.productoId)}>×</button></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
});

export default TablaRenglones;
