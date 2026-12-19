import { useMemo, useState } from 'react';
import { formatCurrency } from '../../../utils/money';
import { leerPrecio, precioKgDe, totalizar } from '../../../utils/datosFiscales';
import { nuevaBoleta } from '../../../utils/boletasVenta';

const hoy = () => new Date().toISOString().slice(0, 10);
const renglonVacio = () => ({ productoId: '', kg: '', precioKg: '' });

/** Boleta de venta creada en Facturación: cliente de la ficha, kilos por producto y precio por kg de su ficha. */
export default function NuevaBoletaForm({ clientes, productos, inicial = null, onGuardar, onCancelar }) {
  const [clienteId, setClienteId] = useState(inicial?.clienteId || '');
  const [fecha, setFecha] = useState(inicial?.fecha ? String(inicial.fecha).slice(0, 10) : hoy());
  const [renglones, setRenglones] = useState([renglonVacio()]);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cliente = clientes.find((c) => c.id === clienteId) || null;
  const actualizar = (i, cambios) => setRenglones((rs) => rs.map((r, j) => (j === i ? { ...r, ...cambios } : r)));

  const elegirProducto = (i, productoId) => {
    // Trae el precio por kg de la ficha del cliente; si no tiene, queda vacío para escribirlo.
    const p = cliente ? precioKgDe(cliente, productoId) : null;
    actualizar(i, { productoId, precioKg: p != null ? String(p) : '' });
  };
  const elegirCliente = (id) => {
    setClienteId(id);
    const c = clientes.find((x) => x.id === id);
    setRenglones((rs) => rs.map((r) => (r.productoId && c ? { ...r, precioKg: precioKgDe(c, r.productoId) != null ? String(precioKgDe(c, r.productoId)) : r.precioKg } : r)));
  };

  const calculo = useMemo(() => totalizar(renglones.map((r) => ({
    kg: leerPrecio(r.kg) || 0, precioKg: leerPrecio(r.precioKg) || 0,
  }))), [renglones]);

  const guardar = async () => {
    if (!cliente) { setError('Elegí el cliente.'); return; }
    const validos = renglones
      .map((r) => ({ producto: productos.find((p) => p.id === r.productoId)?.descripcion, productoId: r.productoId, kg: leerPrecio(r.kg), precioKg: leerPrecio(r.precioKg) }))
      .filter((r) => r.productoId && r.kg > 0 && r.precioKg > 0);
    if (validos.length === 0) { setError('Cargá al menos un producto con kilos y precio por kg.'); return; }
    setGuardando(true); setError('');
    try {
      await onGuardar(nuevaBoleta({ cliente, fecha, renglones: validos }));
    } catch (e) {
      console.error(e); setError('No se pudo guardar la boleta. Probá de nuevo.'); setGuardando(false);
    }
  };

  return (
    <div className="fz-pagina">
      {inicial?.aviso && <div className="fz-aviso" style={{ marginTop: 0 }}>{inicial.aviso}</div>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '2 1 240px' }}>
          <label htmlFor="nb-cliente" className="fz-lbl" style={{ display: 'block', marginTop: 0 }}>Cliente (de la ficha)</label>
          <select id="nb-cliente" className="fz-input fz-select" style={{ width: '100%' }} value={clienteId} onChange={(e) => elegirCliente(e.target.value)}>
            <option value="">Elegí un cliente…</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div style={{ flex: '1 1 150px' }}>
          <label htmlFor="nb-fecha" className="fz-lbl" style={{ display: 'block', marginTop: 0 }}>Fecha</label>
          <input id="nb-fecha" type="date" className="fz-input" style={{ width: '100%', minWidth: 0 }} value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
      </div>

      <div className="fz-lbl">Productos (por kg)</div>
      <table className="fz-tabla">
        <thead><tr><th scope="col">Producto</th><th scope="col" className="fz-der">Kg</th><th scope="col" className="fz-der">$ por kg</th><th scope="col" className="fz-der">Total</th><th scope="col"><span className="visually-hidden">Quitar</span></th></tr></thead>
        <tbody>
          {renglones.map((r, i) => (
            <tr key={i}>
              <td>
                <select className="fz-input fz-select" style={{ minWidth: 0, width: '100%' }} aria-label={`Producto ${i + 1}`} value={r.productoId} onChange={(e) => elegirProducto(i, e.target.value)}>
                  <option value="">Producto…</option>
                  {productos.map((p) => <option key={p.id} value={p.id}>{p.descripcion}</option>)}
                </select>
              </td>
              <td className="fz-der"><input className="fz-precio" style={{ width: 80 }} inputMode="decimal" aria-label={`Kilos ${i + 1}`} value={r.kg} onChange={(e) => actualizar(i, { kg: e.target.value })} /></td>
              <td className="fz-der"><input className="fz-precio" inputMode="decimal" aria-label={`Precio por kg ${i + 1}`} value={r.precioKg} onChange={(e) => actualizar(i, { precioKg: e.target.value })} /></td>
              <td className="fz-der">{formatCurrency(calculo.renglones[i]?.subtotal || 0)}</td>
              <td>{renglones.length > 1 && <button type="button" className="fz-btn fz-btn--sec" aria-label={`Quitar renglón ${i + 1}`} onClick={() => setRenglones((rs) => rs.filter((_, j) => j !== i))}>Quitar</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" className="fz-btn fz-btn--sec" onClick={() => setRenglones((rs) => [...rs, renglonVacio()])}>+ Agregar producto</button>
        <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>Total: {formatCurrency(calculo.total)}</div>
      </div>
      {cliente && renglones.some((r) => r.productoId && precioKgDe(cliente, r.productoId) == null) && (
        <div className="fz-aviso">Algún producto no tiene precio por kg en la ficha de {cliente.nombre}. Escribilo acá o cargalo en <em>Clientes y precios</em> para la próxima.</div>
      )}
      {error && <div className="fz-aviso" role="alert" style={{ borderLeftColor: '#b42318', background: '#fdecea', color: '#7a1b13' }}>{error}</div>}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="fz-btn fz-btn--sec" onClick={onCancelar}>Cancelar</button>
        <button type="button" className="fz-btn" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar boleta de venta'}</button>
      </div>
    </div>
  );
}
