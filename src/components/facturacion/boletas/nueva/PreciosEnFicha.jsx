import { miles } from './formato';

/** Ofrece guardar en la ficha del cliente los precios escritos en la boleta: así la próxima ya aparecen puestos. */
export default function PreciosEnFicha({ precios, cliente, nombreDe, elegido, onElegir }) {
  const { nuevos, distintos, varios } = precios;
  if (!nuevos.length && !distintos.length && !varios.length) return null;
  const tilde = (clave, titulo, detalle) => (
    <label className="nb-en-ficha">
      <input type="checkbox" checked={elegido[clave]} onChange={(e) => onElegir({ ...elegido, [clave]: e.target.checked })} />
      <span><b>{titulo}</b><br />{detalle}</span>
    </label>
  );
  return (
    <section aria-label="Precios en la ficha del cliente">
      {nuevos.length > 0 && tilde('nuevos', `Guardar en la ficha de ${cliente.nombre} los precios que no tenía`,
        nuevos.map((p) => `${nombreDe(p.productoId)} $${miles(p.precioKg)}`).join(' · '))}
      {distintos.length > 0 && tilde('distintos', 'Cambiar también los que ya tenía con otro precio',
        distintos.map((p) => `${nombreDe(p.productoId)}: de $${miles(p.antes)} a $${miles(p.precioKg)}`).join(' · '))}
      {varios.map((p) => (
        <label key={p.productoId} className="nb-en-ficha nb-en-ficha--varios">
          <span><b>{nombreDe(p.productoId)} va con más de un precio.</b> ¿Cuál queda en la ficha de {cliente.nombre}?</span>
          <select className="nb-select" value={p.precios.includes(elegido.varios[p.productoId]) ? elegido.varios[p.productoId] : ''}
            onChange={(e) => onElegir({ ...elegido, varios: { ...elegido.varios, [p.productoId]: Number(e.target.value) || null } })}>
            <option value="">{p.antes != null ? `Dejar el que tiene ($${miles(p.antes)})` : 'No guardar ninguno'}</option>
            {p.precios.filter((x) => x !== p.antes).map((x) => <option key={x} value={x}>${miles(x)}</option>)}
          </select>
        </label>
      ))}
    </section>
  );
}
