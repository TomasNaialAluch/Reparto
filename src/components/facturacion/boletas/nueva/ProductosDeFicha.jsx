import { precioKgDe } from '../../../../utils/datosFiscales';
import { miles } from './formato';

/** Los productos con precio en la ficha del cliente: cada toque suma un renglón (se sacan con la × del renglón). */
export default function ProductosDeFicha({ cliente, productos, elegidos, onSumar }) {
  const deSuFicha = productos
    .filter((p) => precioKgDe(cliente, p.id) != null)
    .sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion), 'es'));
  if (deSuFicha.length === 0) return null;
  return (
    <div className="nb-rapido">
      <div className="nb-lbl">Lo que tiene en su ficha (con su precio) · tocá para sumar, y otra vez para otra pesada</div>
      <div className="nb-chips">
        {deSuFicha.map((p) => {
          const veces = elegidos.filter((id) => id === p.id).length;
          return (
            <button key={p.id} type="button" className={`nb-chip${veces ? ' puesto' : ''}`} onClick={() => onSumar(p)}>
              {veces ? '✓' : '+'} {p.descripcion}{veces > 1 ? ` ×${veces}` : ''} <i>${miles(precioKgDe(cliente, p.id))}</i>
            </button>
          );
        })}
      </div>
    </div>
  );
}
