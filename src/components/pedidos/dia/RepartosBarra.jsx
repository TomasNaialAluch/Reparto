// Barra de repartos del día: crear Reparto 1, 2, 3… (con descripción opcional), filtrar por reparto
// y mandar a un reparto los pedidos tildados en la tabla.
import { useState } from 'react';
import { cuentaPorReparto, nombreReparto } from '../../../utils/repartosPedidos';

export default function RepartosBarra({ repartos, pedidos, filtro, onFiltro, marcados, onCrear, onFacturar, onAsignar, onBorrar, onDescripcion, onZonas }) {
  const [creando, setCreando] = useState(false);
  const [desc, setDesc] = useState('');
  const [error, setError] = useState('');
  const cuenta = cuentaPorReparto(pedidos, repartos);
  const elegido = repartos.find((r) => r.id === filtro);

  const crear = async (e) => {
    e.preventDefault();
    try { const id = await onCrear(desc); setDesc(''); setCreando(false); setError(''); onFiltro(id); } catch (err) { console.error(err); setError('No se pudo crear el reparto.'); }
  };
  const asignar = async (id) => {
    try { await onAsignar(id); setError(''); } catch (err) { console.error(err); setError('No se pudo asignar el reparto.'); }
  };

  return (
    <section className="pedidos-card pedidos-repartos" aria-label="Repartos del día">
      <div className="pedidos-filtros">
        <button type="button" className={`pedidos-chip${filtro === 'todos' ? ' on' : ''}`} onClick={() => onFiltro('todos')}>Todos los pedidos</button>
        {repartos.map((r) => (
          <button key={r.id} type="button" className={`pedidos-chip${filtro === r.id ? ' on' : ''}`} onClick={() => onFiltro(r.id)} title={r.descripcion || ''}>
            {nombreReparto(r)} <span className="pedidos-mono">{cuenta[r.id]}</span>
          </button>
        ))}
        {repartos.length > 0 && (
          <button type="button" className={`pedidos-chip${filtro === 'sin' ? ' on' : ''}`} onClick={() => onFiltro('sin')}>Sin reparto <span className="pedidos-mono">{cuenta.sin}</span></button>
        )}
        {!creando && <button type="button" className="pedidos-boton" onClick={() => setCreando(true)}>+ Nuevo reparto</button>}
        {onZonas && <button type="button" className="pedidos-boton" onClick={onZonas}>Días y zonas de reparto</button>}
      </div>
      {creando && (
        <form className="pedidos-repartos-nuevo" onSubmit={crear}>
          <input autoFocus value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Descripción (opcional): Reparto a la ciudad…" aria-label="Descripción del reparto" />
          <button type="submit" className="pedidos-boton">Crear reparto {repartos.reduce((m, r) => Math.max(m, r.numero || 0), 0) + 1}</button>
          <button type="button" className="pedidos-boton" onClick={() => { setCreando(false); setDesc(''); }}>Cancelar</button>
        </form>
      )}
      {elegido && (
        <div className="pedidos-repartos-det">
          <input defaultValue={elegido.descripcion || ''} key={elegido.id} placeholder="Agregar descripción" aria-label={`Descripción del reparto ${elegido.numero}`}
            onBlur={(e) => e.target.value.trim() !== (elegido.descripcion || '') && onDescripcion(elegido.id, e.target.value)} />
          <button type="button" className="pedidos-boton" onClick={() => onBorrar(elegido)} title="Borra el reparto; sus pedidos quedan sin reparto">Borrar reparto</button>
        </div>
      )}
      {elegido && (
        <div className="pedidos-repartos-accion">
          <span><b>{nombreReparto(elegido)}</b>: {cuenta[elegido.id]} {cuenta[elegido.id] === 1 ? 'pedido' : 'pedidos'}</span>
          <button type="button" className="pedidos-boton pedidos-boton--dorado" disabled={!cuenta[elegido.id]} onClick={() => onFacturar(elegido.id)}>Validar y facturar reparto {elegido.numero} →</button>
        </div>
      )}
      {marcados.size > 0 && (
        <div className="pedidos-repartos-asignar" role="status">
          <b>{marcados.size}</b> {marcados.size === 1 ? 'pedido elegido' : 'pedidos elegidos'}: mandar a
          {repartos.map((r) => <button key={r.id} type="button" className="pedidos-boton" onClick={() => asignar(r.id)}>Reparto {r.numero}</button>)}
          <button type="button" className="pedidos-boton" onClick={() => asignar(null)}>Sin reparto</button>
          {repartos.length === 0 && <span className="pedidos-sub">Primero creá un reparto.</span>}
        </div>
      )}
      {error && <div style={{ color: '#8b1c26' }} role="alert">{error}</div>}
    </section>
  );
}
