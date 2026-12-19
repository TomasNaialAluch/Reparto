import { useMemo, useState } from 'react';
import { gruposParecidos, accionesUnificar } from '../../../utils/ordenProductos';

const cod = (c) => (c == null ? 'sin número' : String(c).padStart(2, '0'));

/** Unificar productos repetidos en cualquier momento: se elige cuáles, cuál queda, se revisa y se confirma. Nada se borra. */
export default function UnificarProductos({ productos, onAplicar, onCerrar }) {
  const [elegidos, setElegidos] = useState([]);
  const [principalId, setPrincipalId] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [confirmo, setConfirmo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const grupos = useMemo(() => gruposParecidos(productos), [productos]);
  const q = busqueda.trim().toLowerCase();
  const visibles = productos.filter((p) => !q || p.descripcion.toLowerCase().includes(q) || elegidos.includes(p.id));
  const acciones = useMemo(() => accionesUnificar(productos, elegidos, principalId), [productos, elegidos, principalId]);
  const principal = productos.find((p) => p.id === principalId);

  const elegirGrupo = (g) => { setElegidos(g.map((p) => p.id)); setPrincipalId((g.find((p) => p.codigo != null) || g[0]).id); setConfirmo(false); };
  const alternar = (id) => {
    setConfirmo(false);
    setElegidos((l) => {
      const nueva = l.includes(id) ? l.filter((x) => x !== id) : [...l, id];
      if (!nueva.includes(principalId)) setPrincipalId(nueva[0] || '');
      return nueva;
    });
  };

  const aplicar = async () => {
    setGuardando(true); setError('');
    try { await onAplicar(acciones); } catch (e) { console.error(e); setError('No se pudo guardar. No se cambió nada; probá de nuevo.'); setGuardando(false); }
  };

  return (
    <div className="fz-panel" style={{ marginBottom: 16 }}>
      <h2>Unificar productos repetidos</h2>
      <p className="fz-suave" style={{ marginTop: 0 }}>
        Elegí los productos que son el mismo y marcá cuál queda como principal. Los demás se archivan (no se borran) y sus nombres pasan a ser alias del principal: de ahí en más Pedidos, Mercadería y las facturas nuevas los reconocen como ese producto. Lo ya registrado en el pasado conserva el nombre con el que se cargó.
      </p>
      {grupos.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <div className="fz-lbl" style={{ marginTop: 0 }}>Posibles repetidos</div>
          {grupos.map((g) => (
            <button key={g[0].id} type="button" className="fz-btn fz-btn--sec" style={{ margin: '0 6px 6px 0' }} onClick={() => elegirGrupo(g)}>
              {g.map((p) => p.descripcion).join(' = ')}
            </button>
          ))}
        </div>
      )}
      <label htmlFor="un-buscar" className="fz-lbl" style={{ display: 'block', marginTop: 0 }}>Buscar producto</label>
      <input id="un-buscar" className="fz-input" style={{ width: '100%' }} value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Escribí parte del nombre" />
      <div style={{ maxHeight: 260, overflow: 'auto', marginTop: 8 }}>
        <table className="fz-tabla">
          <caption className="visually-hidden">Productos</caption>
          <thead><tr><th scope="col">Unir</th><th scope="col">Producto</th><th scope="col">Número</th><th scope="col">Queda como principal</th></tr></thead>
          <tbody>
            {visibles.map((p) => (
              <tr key={p.id}>
                <td><input type="checkbox" aria-label={`Unir ${p.descripcion}`} checked={elegidos.includes(p.id)} onChange={() => alternar(p.id)} /></td>
                <td><strong>{p.descripcion}</strong></td>
                <td className="fz-suave">{cod(p.codigo)}</td>
                <td>{elegidos.includes(p.id) && <input type="radio" name="un-principal" aria-label={`${p.descripcion} queda como principal`} checked={principalId === p.id} onChange={() => { setPrincipalId(p.id); setConfirmo(false); }} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {acciones.length > 0 && principal && (
        <div className="fz-aviso">
          <strong>Va a quedar así:</strong> "{principal.descripcion}" sigue como producto principal
          {principal.codigo == null && acciones[0].codigoDestino != null ? ` y toma el número ${cod(acciones[0].codigoDestino)}` : ''}.
          Se archivan y pasan a ser alias: {acciones.map((a) => `"${productos.find((p) => p.id === a.id)?.descripcion}"`).join(', ')}.
        </div>
      )}
      {error && <div className="fz-aviso" role="alert" style={{ borderLeftColor: '#b42318', background: '#fdecea', color: '#7a1b13' }}>{error}</div>}
      <label style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <input type="checkbox" checked={confirmo} disabled={acciones.length === 0} onChange={(e) => setConfirmo(e.target.checked)} />
        <span>Revisé el resultado y quiero unificarlos.</span>
      </label>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 12 }}>
        <button type="button" className="fz-btn fz-btn--sec" onClick={onCerrar} disabled={guardando}>Cancelar</button>
        <button type="button" className="fz-btn" disabled={!confirmo || acciones.length === 0 || guardando} onClick={aplicar}>{guardando ? 'Guardando…' : 'Unificar'}</button>
      </div>
    </div>
  );
}
