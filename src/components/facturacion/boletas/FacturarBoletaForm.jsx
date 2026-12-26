import { useMemo, useState } from 'react';
import { formatCurrency } from '../../../utils/money';
import { fiscalDeContacto, faltantesParaFacturar, tipoFacturaSugerido, formatearCuit, AYUDA_IVA } from '../../../utils/datosFiscales';
import { ajustesDe, itemsParaFactura, validarJuntar } from '../../../utils/boletasVenta';
import { rotuloAjuste } from '../../../utils/ajustesBoleta';
import { TIPOS_FACTURA } from '../constants';

const IVAS = [0, 10.5, 21];
const fechaCorta = (f) => { const [y, m, d] = String(f || '').slice(0, 10).split('-'); return d && m ? `${d}/${m}/${y}` : String(f || ''); };

/**
 * Paso 2 de 2: revisar y confirmar antes de emitir. Nada se emite hasta tildar la casilla y confirmar.
 * Recibe boletas (una o varias del mismo cliente) y la ficha del cliente.
 */
export default function FacturarBoletaForm({ boletas, cliente, onEmitir, onCancelar }) {
  const fiscal = fiscalDeContacto(cliente);
  const faltan = cliente ? faltantesParaFacturar(cliente) : ['cliente'];
  const problema = validarJuntar(boletas);
  const [tipo, setTipo] = useState(() => tipoFacturaSugerido(fiscal.condicionIVA));
  const [ivaPct, setIvaPct] = useState(0);
  const [reviso, setReviso] = useState(false);
  const [emitiendo, setEmitiendo] = useState(false);
  const [error, setError] = useState('');

  const [excluidos, setExcluidos] = useState([]);
  const ajustes = useMemo(() => ajustesDe(boletas), [boletas]);
  const items = useMemo(() => itemsParaFactura(boletas, excluidos).map((i) => ({
    ...i, prTotal: (parseFloat(i.cantidad) || 0) * (parseFloat(i.precioUnit) || 0),
  })), [boletas, excluidos]);
  const subtotal = items.reduce((a, i) => a + i.prTotal, 0);
  const iva = subtotal * (ivaPct / 100);
  const total = subtotal + iva;
  const bloqueado = !!problema || faltan.length > 0;

  const emitir = async () => {
    setEmitiendo(true); setError('');
    try {
      await onEmitir({
        clienteId: cliente.id, clienteNombre: cliente.nombre, tipo, ivaPct,
        items, subtotal, total, fecha: new Date().toISOString(),
      });
    } catch (e) {
      setError(e.message || 'No se pudo emitir. Probá de nuevo.');
      setEmitiendo(false);
    }
  };

  return (
    <div className="fz-pagina">
      <p className="fz-suave" style={{ marginTop: 0 }}>
        Paso 2 de 2: revisá y confirmá. Una vez emitida, la factura <strong>no se puede borrar ni editar</strong>: si hay un error se anula con una nota de crédito.
      </p>

      {problema && <div className="fz-aviso" role="alert">{problema}</div>}
      {faltan.length > 0 && (
        <div className="fz-aviso" role="alert">
          A este cliente le falta <strong>{faltan.join(' y ')}</strong> para poder facturarle. Completalo en <em>Clientes y precios</em> → Editar ficha.
        </div>
      )}

      <table className="fz-tabla" style={{ marginTop: 8 }}>
        <tbody>
          <tr><th scope="row">Cliente</th><td><strong>{cliente?.nombre}</strong></td></tr>
          <tr><th scope="row">CUIT / IVA</th><td>{fiscal.nroDoc ? `${fiscal.tipoDoc} ${formatearCuit(fiscal.nroDoc)}` : 'Sin documento'} · {fiscal.condicionIVA}<div className="fz-suave" style={{ fontSize: '.85rem' }}>{AYUDA_IVA[fiscal.condicionIVA]}</div></td></tr>
          <tr><th scope="row"><label htmlFor="fz-tipo">Comprobante</label></th><td>
            <select id="fz-tipo" className="fz-input fz-select" style={{ minWidth: 0 }} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              {TIPOS_FACTURA.map((t) => <option key={t}>{t}</option>)}
            </select> <span className="fz-suave">Sugerido según el IVA del cliente: {tipoFacturaSugerido(fiscal.condicionIVA)}. El número se asigna recién al emitir, para que nunca se repita.</span>
          </td></tr>
          <tr><th scope="row">Boletas de venta</th><td>{boletas.map((b) => fechaCorta(b.fecha)).join(', ')}</td></tr>
        </tbody>
      </table>

      {ajustes.length > 0 && (
        <fieldset style={{ margin: '10px 0', padding: 10, border: '1px solid #7b8794' }}>
          <legend>Descuentos y ajustes de la boleta: elegí cuáles van en la factura</legend>
          {ajustes.map((a) => (
            <label key={a.clave} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={!excluidos.includes(a.clave)}
                onChange={(e) => setExcluidos((x) => (e.target.checked ? x.filter((k) => k !== a.clave) : [...x, a.clave]))} />
              <span>{rotuloAjuste(a)}: <strong>{a.monto < 0 ? '−' : '+'}{formatCurrency(Math.abs(a.monto))}</strong></span>
            </label>
          ))}
          <div className="fz-suave" style={{ fontSize: '.85rem' }}>La boleta no cambia: lo que destildes solo queda afuera de esta factura.</div>
        </fieldset>
      )}

      <div className="fz-lbl">Detalle</div>
      <table className="fz-tabla">
        <thead><tr><th scope="col">Producto</th><th scope="col" className="fz-der">Cantidad</th><th scope="col" className="fz-der">Precio</th><th scope="col" className="fz-der">Total</th></tr></thead>
        <tbody>
          {items.map((i, k) => (
            <tr key={k}><td>{i.descripcion}</td><td className="fz-der">{i.cantidad} {i.unidad === 'kg' ? 'kg' : ''}</td><td className="fz-der">{formatCurrency(parseFloat(i.precioUnit) || 0)}{i.unidad === 'kg' ? ' /kg' : ''}</td><td className="fz-der">{formatCurrency(i.prTotal)}</td></tr>
          ))}
        </tbody>
      </table>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
        <div>
          <label htmlFor="fz-iva-pct" className="fz-lbl" style={{ display: 'block', marginTop: 0 }}>IVA que se suma</label>
          <select id="fz-iva-pct" className="fz-input fz-select" style={{ minWidth: 0 }} value={ivaPct} onChange={(e) => setIvaPct(Number(e.target.value))}>
            {IVAS.map((v) => <option key={v} value={v}>{v === 0 ? 'Sin IVA (0%)' : `${v}%`}</option>)}
          </select>
          <div className="fz-suave" style={{ fontSize: '.85rem', maxWidth: 260 }}>Los precios de la boleta se toman como netos y el IVA se suma encima.</div>
        </div>
        <div className="fz-der">
          <div className="fz-suave">Subtotal: {formatCurrency(subtotal)}</div>
          <div className="fz-suave">IVA ({ivaPct}%): {formatCurrency(iva)}</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700 }}>Total a facturar: {formatCurrency(total)}</div>
        </div>
      </div>

      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 14, padding: 10, border: '1px solid #7b8794', background: '#f8fafc' }}>
        <input type="checkbox" checked={reviso} onChange={(e) => setReviso(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2 }} />
        <span>Revisé el cliente, los kilos, los precios y el total.</span>
      </label>

      {error && <div className="fz-aviso" role="alert" style={{ borderLeftColor: '#b42318', background: '#fdecea', color: '#7a1b13' }}>{error}</div>}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="fz-btn fz-btn--sec" onClick={onCancelar} disabled={emitiendo}>Volver y corregir</button>
        <button type="button" className="fz-btn" style={{ background: '#1b5e3a', borderColor: '#1b5e3a' }}
          disabled={!reviso || bloqueado || emitiendo || total <= 0} onClick={emitir}>
          {emitiendo ? 'Emitiendo…' : 'Emitir factura'}
        </button>
      </div>
    </div>
  );
}
