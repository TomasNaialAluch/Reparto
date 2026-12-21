import IconoImpresora from './IconoImpresora';

/**
 * Botones para la impresora térmica: imprimir un ticket por cada pedido pendiente (de los que se ven con el filtro)
 * y elegir el ancho del papel (58 u 80 mm, queda guardado en este equipo).
 */
export default function BarraImpresion({ pendientes, ancho, onAncho, onImprimir }) {
  return (
    <div className="pedidos-imprimir">
      <button type="button" className="pedidos-boton pedidos-boton--imprimir" disabled={!pendientes} onClick={onImprimir}
        title="Un ticket por pedido, para que cada operario arme el suyo">
        <IconoImpresora /> Imprimir tickets para armar <span className="pedidos-mono">({pendientes})</span>
      </button>
      <label className="pedidos-papel">
        <span>Papel</span>
        <select value={ancho} onChange={(e) => onAncho(Number(e.target.value))} aria-label="Ancho del papel de la impresora">
          <option value={80}>80 mm</option>
          <option value={58}>58 mm</option>
        </select>
      </label>
    </div>
  );
}
