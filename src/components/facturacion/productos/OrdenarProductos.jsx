import { useMemo, useState } from 'react';
import { proponerOrden, numerar } from '../../../utils/ordenProductos';

/** Productos sin número de facturación: se unen a uno parecido o reciben un número. Se confirma antes de aplicar. */
export default function OrdenarProductos({ productos, onAplicar, onCerrar }) {
  const inicial = useMemo(() => proponerOrden(productos), [productos]);
  const [eleccion, setEleccion] = useState(() => Object.fromEntries(inicial.map((f) => [f.producto.id, f.candidato ? `unir:${f.candidato.id}` : 'numerar'])));
  const [confirmo, setConfirmo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const conCodigo = useMemo(() => productos.filter((p) => p.codigo != null).sort((a, b) => a.descripcion.localeCompare(b.descripcion, 'es')), [productos]);

  const filas = useMemo(() => numerar(inicial.map((f) => {
    const e = eleccion[f.producto.id] || 'numerar';
    const destino = e.startsWith('unir:') ? productos.find((p) => p.id === e.slice(5)) : null;
    return { ...f, accion: destino ? 'unir' : 'numerar', candidato: destino };
  }), productos), [inicial, eleccion, productos]);

  const unir = filas.filter((f) => f.accion === 'unir').length;
  const aplicar = async () => {
    setGuardando(true); setError('');
    try {
      await onAplicar(filas.map((f) => (f.accion === 'unir'
        ? { id: f.producto.id, accion: 'unir', destinoId: f.candidato.id }
        : { id: f.producto.id, accion: 'numerar', codigo: f.codigoNuevo })));
    } catch (e) { console.error(e); setError('No se pudo guardar. No se cambió nada; probá de nuevo.'); setGuardando(false); }
  };

  if (!filas.length) return <div className="fz-panel"><p>Todos los productos ya tienen número.</p><button type="button" className="fz-btn fz-btn--sec" onClick={onCerrar}>Cerrar</button></div>;

  return (
    <div className="fz-panel" style={{ marginBottom: 16 }}>
      <h2>Ordenar productos sin número</h2>
      <p className="fz-suave" style={{ marginTop: 0 }}>
        Estos productos no tienen número de facturación. Si es el mismo que otro, elegí "Es el mismo que…": se archiva (no se borra) y su nombre queda como alias del otro, así Pedidos y Mercadería siguen reconociéndolo. Si no, se le pone el número que sigue.
      </p>
      <table className="fz-tabla">
        <caption className="visually-hidden">Productos sin número</caption>
        <thead><tr><th scope="col">Producto</th><th scope="col">Qué hacer</th><th scope="col">Queda así</th></tr></thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.producto.id}>
              <td><strong>{f.producto.descripcion}</strong></td>
              <td>
                <select className="fz-input" aria-label={`Qué hacer con ${f.producto.descripcion}`} value={eleccion[f.producto.id]}
                  onChange={(e) => { setConfirmo(false); setEleccion((m) => ({ ...m, [f.producto.id]: e.target.value })); }}>
                  <option value="numerar">Ponerle un número nuevo</option>
                  {conCodigo.map((c) => <option key={c.id} value={`unir:${c.id}`}>Es el mismo que… {String(c.codigo).padStart(2, '0')} · {c.descripcion}</option>)}
                </select>
              </td>
              <td className="fz-suave">{f.accion === 'unir' ? `Se archiva y se une a "${f.candidato.descripcion}"` : `Número ${String(f.codigoNuevo).padStart(2, '0')}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {error && <div className="fz-aviso" role="alert" style={{ borderLeftColor: '#b42318', background: '#fdecea', color: '#7a1b13' }}>{error}</div>}
      <label style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />
        <span>Revisé la lista: se van a unir {unir} y a numerar {filas.length - unir}.</span>
      </label>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 12 }}>
        <button type="button" className="fz-btn fz-btn--sec" onClick={onCerrar} disabled={guardando}>Cancelar</button>
        <button type="button" className="fz-btn" disabled={!confirmo || guardando} onClick={aplicar}>{guardando ? 'Guardando…' : 'Aplicar'}</button>
      </div>
    </div>
  );
}
