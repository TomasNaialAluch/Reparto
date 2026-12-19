import { useMemo, useState } from 'react';
import { leerLista, vistaPrevia, aCrear, aVincular } from '../../../utils/cargaProductos';

const ETQ = { nuevo: ['fz-etq--ok', 'Nuevo'], existe: ['fz-etq--info', 'Ya existe en el catálogo'], repetido: ['fz-etq--falta', 'Repetido en la lista'] };

/** Pegar una lista de productos, revisar la vista previa y guardar de una sola vez. */
export default function CargaMasivaProductos({ existentes, onGuardar, onCerrar }) {
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const previa = useMemo(() => vistaPrevia(leerLista(texto), existentes), [texto, existentes]);
  const nuevos = aCrear(previa);
  const vincular = aVincular(previa);
  const aGuardar = [...nuevos, ...vincular];

  const guardar = async () => {
    setGuardando(true); setError('');
    try { await onGuardar(aGuardar); } catch (e) { console.error(e); setError('No se pudo guardar. Probá de nuevo: lo que ya se guardó no se repite.'); setGuardando(false); }
  };

  return (
    <div className="fz-panel" style={{ marginBottom: 16 }}>
      <h2>Cargar varios productos</h2>
      <p className="fz-suave" style={{ marginTop: 0 }}>Pegá la lista, un producto por línea. Son los mismos productos del resto del programa: los que ya existen (por nombre o alias) no se duplican, solo reciben su código de facturación.</p>
      <label htmlFor="fz-lista-productos" className="fz-lbl" style={{ display: 'block', marginTop: 0 }}>Lista de productos</label>
      <textarea id="fz-lista-productos" rows={6} className="fz-input" style={{ width: '100%' }} value={texto}
        onChange={(e) => setTexto(e.target.value)} placeholder={'Nalga\nPeceto\nBola de lomo'} />
      {previa.length > 0 && (
        <table className="fz-tabla" style={{ marginTop: 10 }}>
          <thead><tr><th scope="col">Producto</th><th scope="col">Qué pasa</th></tr></thead>
          <tbody>{previa.map((r, i) => <tr key={i}><td>{r.descripcion}</td><td><span className={`fz-etq ${ETQ[r.estado][0]}`}>{ETQ[r.estado][1]}</span>{r.sinCodigo && <span className="fz-suave"> · se le asigna código de facturación</span>}</td></tr>)}</tbody>
        </table>
      )}
      {error && <div className="fz-aviso" role="alert" style={{ borderLeftColor: '#b42318', background: '#fdecea', color: '#7a1b13' }}>{error}</div>}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 12 }}>
        <button type="button" className="fz-btn fz-btn--sec" onClick={onCerrar} disabled={guardando}>Cancelar</button>
        <button type="button" className="fz-btn" disabled={aGuardar.length === 0 || guardando} onClick={guardar}>
          {guardando ? 'Guardando…' : `Guardar (${nuevos.length} nuevos, ${vincular.length} ya existentes)`}
        </button>
      </div>
    </div>
  );
}
