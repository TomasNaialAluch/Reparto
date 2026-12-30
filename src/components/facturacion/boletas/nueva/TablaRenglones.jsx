import { forwardRef, useImperativeHandle, useRef } from 'react';
import { formatCurrency } from '../../../../utils/money';
import { leerPrecio } from '../../../../utils/datosFiscales';
import { nombreDeRenglon, nombreVisible } from '../../../../utils/armadoBoleta';

/**
 * Renglones de la boleta: producto (con el nombre editable), kilos, precio por kg (de la ficha o escrito) y subtotal.
 * El Tab va solo por kilos y precio, para cargar rápido: el nombre, "otra pesada" y la × quedan para el mouse
 * (al nombre también se llega con la flecha ← desde los kilos).
 */
const TablaRenglones = forwardRef(function TablaRenglones({ renglones, calculo, nombreDe, onCambiar, onRepetir, onQuitar }, ref) {
  const kilos = useRef({});
  // Desde afuera se puede pedir el foco en los kilos de un renglón (al sumarlo).
  useImperativeHandle(ref, () => ({ enfocarKilos: (i) => kilos.current[i]?.focus() }), []);
  if (renglones.length === 0) return null;
  // Flechas del teclado: ↑↓ cambian de renglón en la misma columna; ←→ pasan entre nombre, kilos y precio
  // (solo cuando el cursor ya está en el borde del texto, para no pisar el editar).
  const moverConFlechas = (e) => {
    const el = e.target;
    if (el.tagName !== 'INPUT' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const fila = Number(el.dataset.fila);
    const col = Number(el.dataset.col);
    let f = fila; let c = col;
    if (e.key === 'ArrowDown') f += 1;
    else if (e.key === 'ArrowUp') f -= 1;
    else if (e.key === 'ArrowRight' && el.selectionStart === el.value.length && el.selectionEnd === el.value.length) c += 1;
    else if (e.key === 'ArrowLeft' && el.selectionStart === 0 && el.selectionEnd === 0) c -= 1;
    else return;
    const sig = e.currentTarget.querySelector(`input[data-fila="${f}"][data-col="${c}"]`);
    if (!sig) return;
    e.preventDefault();
    sig.focus();
    sig.select();
  };
  return (
    <table className="nb-tabla">
      <thead><tr><th scope="col">Producto</th><th scope="col" className="nb-num">Kilos</th><th scope="col" className="nb-num">$ por kg</th><th scope="col" className="nb-num">Subtotal</th><th scope="col"><span className="visually-hidden">Quitar</span></th></tr></thead>
      <tbody onKeyDown={moverConFlechas}>
        {renglones.map((r, i) => {
          const nombre = nombreDeRenglon(renglones, i, nombreDe);
          const deLista = r.productoId ? nombreDe(r.productoId) : '';
          const sinPrecio = !(leerPrecio(r.precioKg) > 0);
          const subtotal = calculo.renglones[i]?.subtotal;
          return (
            <tr key={i}>
              <td>
                <input className="nb-in nb-in--nombre" data-fila={i} data-col={0} tabIndex={-1} maxLength={80} aria-label={`Nombre de ${nombre} en la boleta`}
                  title="Tocá para cambiarle el nombre en esta boleta" placeholder={deLista || 'Nombre del corte'}
                  value={r.nombre ?? deLista} onChange={(e) => onCambiar(i, { nombre: e.target.value })} />
                {deLista && nombreVisible(r, nombreDe) !== deLista && <span className="nb-gris nb-en-lista">en la lista: {deLista}</span>}
                {!r.productoId ? <span className="nb-tag nb-tag--falta">solo en esta boleta</span> : r.deFicha
                  ? <span className="nb-tag nb-tag--ok">precio de su ficha</span>
                  : <span className="nb-tag nb-tag--falta">{sinPrecio ? 'sin precio en su ficha' : 'precio escrito a mano'}</span>}
                <button type="button" className="nb-repetir" tabIndex={-1} title="Otro renglón del mismo corte, para separar las pesadas"
                  aria-label={`Agregar otra pesada de ${nombre}`} onClick={() => onRepetir(i)}>+ otra pesada</button>
              </td>
              <td className="nb-num">
                <input ref={(el) => { kilos.current[i] = el; }} className="nb-in" data-fila={i} data-col={1} inputMode="decimal" aria-label={`Kilos de ${nombre}`}
                  value={r.kg} onChange={(e) => onCambiar(i, { kg: e.target.value })} />
              </td>
              <td className="nb-num">
                <input className={`nb-in${sinPrecio ? ' nb-in--falta' : ''}`} data-fila={i} data-col={2} inputMode="decimal" aria-label={`Precio por kg de ${nombre}`}
                  placeholder="escribilo" value={r.precioKg} onChange={(e) => onCambiar(i, { precioKg: e.target.value, deFicha: false })} />
              </td>
              <td className="nb-num nb-sub">{subtotal ? formatCurrency(subtotal) : '—'}</td>
              <td><button type="button" className="nb-quitar" tabIndex={-1} aria-label={`Quitar ${nombre}`} onClick={() => onQuitar(i)}>×</button></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
});

export default TablaRenglones;
