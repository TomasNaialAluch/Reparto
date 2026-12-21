// Escritorio: menú fijo a la izquierda con dos zonas bien separadas.
// "Operación del día" es el trabajo con clientes y pedidos; "Cerebro del bot" cambia lo que el bot contesta.
const PedidosLateral = ({ pestanas, activa, onElegir, contadores = {}, onNuevo }) => {
  const boton = (p) => {
    const Icono = p.Icono;
    const on = activa === p.clave;
    return (
      <button
        key={p.clave}
        type="button"
        className={`pedidos-lat-item${on ? ' on' : ''}`}
        aria-current={on ? 'page' : undefined}
        onClick={() => onElegir(p.clave)}
      >
        <Icono size={16} />
        <span>{p.titulo}</span>
        {contadores[p.clave] > 0 && <span className="pedidos-lat-pill">{contadores[p.clave]}</span>}
      </button>
    );
  };
  return (
    <nav className="pedidos-lateral" aria-label="Secciones de Pedidos">
      <div className="pedidos-lat-grupo">Operación del día</div>
      {pestanas.filter((p) => p.grupo === 'operacion').map(boton)}
      <button type="button" className="pedidos-lat-nuevo" onClick={onNuevo}>+ Nuevo cliente</button>
      <div className="pedidos-lat-cerebro">
        <div className="pedidos-lat-grupo">Cerebro del bot</div>
        {pestanas.filter((p) => p.grupo === 'cerebro').map(boton)}
      </div>
    </nav>
  );
};

export default PedidosLateral;
