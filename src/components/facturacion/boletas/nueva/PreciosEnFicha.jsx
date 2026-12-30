import { miles } from './formato';

/** Ofrece guardar en la ficha del cliente los precios escritos en la boleta: así la próxima ya aparecen puestos. */
export default function PreciosEnFicha({ precios, cliente, nombreDe, elegido, onElegir }) {
  const { nuevos, distintos } = precios;
  if (!nuevos.length && !distintos.length) return null;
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
    </section>
  );
}
