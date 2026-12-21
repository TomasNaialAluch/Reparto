import { precioKgDe } from '../../../../utils/datosFiscales';
import { miles } from './formato';

/** Los productos con precio en la ficha del cliente: se suman o se sacan con un toque. */
export default function ProductosDeFicha({ cliente, productos, elegidos, onAlternar }) {
  const deSuFicha = productos
    .filter((p) => precioKgDe(cliente, p.id) != null)
    .sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion), 'es'));
  if (deSuFicha.length === 0) return null;
  return (
    <div className="nb-rapido">
      <div className="nb-lbl">Lo que tiene en su ficha (con su precio) · tocá para sumar</div>
      <div className="nb-chips">
        {deSuFicha.map((p) => {
          const puesto = elegidos.includes(p.id);
          return (
            <button key={p.id} type="button" className={`nb-chip${puesto ? ' puesto' : ''}`} aria-pressed={puesto} onClick={() => onAlternar(p)}>
              {puesto ? '✓' : '+'} {p.descripcion} <i>${miles(precioKgDe(cliente, p.id))}</i>
            </button>
          );
        })}
      </div>
    </div>
  );
}
