import { useState } from 'react';
import { MODOS } from '../../../utils/consultaFacturas';
import { formatCurrency } from '../../../utils/money';
import { formatearComprobante } from '../constants';
import { IconPlus, IconReceipt, IconPrinter } from '../../gestionSemanal/icons';
import PrintDocument from '../../PrintDocument';

const th = {
  textAlign: 'left', padding: '8px 12px', fontSize: '0.8rem', fontWeight: 600,
  color: '#3e4c59', textTransform: 'uppercase', letterSpacing: '0.05em',
  background: '#eef2f6', borderBottom: '2px solid #0f2336', whiteSpace: 'nowrap',
};

const td = {
  padding: '9px 12px', fontSize: '0.9rem', color: '#14212b',
  borderBottom: '1px solid #d9e0e6', whiteSpace: 'nowrap',
};

export default function FacturasList({
  facturas, loading, error, aviso, pagina, haySiguiente, total, filtro, onFiltro, clientes = [],
  onSiguiente, onAnterior, onSelectFactura, onAddNew,
}) {
  // Lo seleccionado se recuerda por id aunque se cambie de página (para imprimir un resumen).
  const [seleccionadas, setSeleccionadas] = useState(() => new Map());
  const [showPrint, setShowPrint] = useState(false);
  const filtradas = facturas;
  const set = (cambios) => onFiltro({ ...filtro, ...cambios });

  const toggleSeleccion = (f) => setSeleccionadas(prev => {
    const next = new Map(prev);
    if (next.has(f.id)) next.delete(f.id); else next.set(f.id, f);
    return next;
  });

  const todasFiltradasSeleccionadas = filtradas.length > 0 && filtradas.every(f => seleccionadas.has(f.id));
  const toggleSeleccionarTodas = () => setSeleccionadas(prev => {
    const next = new Map(prev);
    if (todasFiltradasSeleccionadas) filtradas.forEach(f => next.delete(f.id));
    else filtradas.forEach(f => next.set(f.id, f));
    return next;
  });

  const facturasSeleccionadas = [...seleccionadas.values()];
  const totalSeleccionado = facturasSeleccionadas.reduce((sum, f) => sum + (f.anulada ? 0 : f.total), 0);
  const paginaSegura = pagina + 1;

  return (
    <div>
      {/* Búsqueda + nueva factura + imprimir seleccionadas */}
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1, minWidth: 260, flexWrap: 'wrap' }}>
          <label className="visually-hidden" htmlFor="fz-modo">Ver facturas</label>
          <select id="fz-modo" className="fz-input" value={filtro.modo} onChange={(e) => set({ modo: e.target.value })}>
            {Object.entries(MODOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          {filtro.modo === 'mes' && <input type="month" aria-label="Mes" className="fz-input" value={filtro.mes} onChange={(e) => set({ mes: e.target.value })} />}
          {filtro.modo === 'numero' && <input type="text" inputMode="numeric" aria-label="Número de comprobante" placeholder="Ej: 16562252" className="fz-input" value={filtro.numero} onChange={(e) => set({ numero: e.target.value })} />}
          {filtro.modo === 'cliente' && (
            <select aria-label="Cliente" className="fz-input" value={filtro.clienteId} onChange={(e) => set({ clienteId: e.target.value })}>
              <option value="">Elegí un cliente…</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
            </select>
          )}
          {filtro.modo === 'fechas' && (<>
            <input type="date" aria-label="Desde" className="fz-input" value={filtro.desde} onChange={(e) => set({ desde: e.target.value })} />
            <input type="date" aria-label="Hasta" className="fz-input" value={filtro.hasta} onChange={(e) => set({ hasta: e.target.value })} />
          </>)}
        </div>
        <button
          onClick={() => setShowPrint(true)}
          disabled={seleccionadas.size === 0}
          className="d-inline-flex align-items-center gap-2"
          style={{
            border: '1px solid #7b8794', borderRadius: '4px', padding: '8px 14px',
            background: 'transparent', color: seleccionadas.size === 0 ? '#52606d' : '#1b3a56',
            fontWeight: 600, fontSize: '0.9rem', whiteSpace: 'nowrap',
            cursor: seleccionadas.size === 0 ? 'not-allowed' : 'pointer', transition: 'all 0.15s',
          }}
        >
          <IconPrinter size={13} /> Imprimir {seleccionadas.size > 0 ? `(${seleccionadas.size})` : ''}
        </button>
        <button
          data-ir="factura-nueva"
          onClick={onAddNew}
          className="d-inline-flex align-items-center gap-2"
          style={{
            border: 'none', borderRadius: '4px', padding: '8px 16px',
            background: '#0f2336', color: 'white', fontWeight: 600, fontSize: '0.9rem',
            cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background 0.15s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#1b3a56'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#0f2336'; }}
        >
          <IconPlus size={14} /> Nueva Factura
        </button>
      </div>

      {/* Tabla */}
      <div style={{ border: '1px solid #c3ccd5', borderRadius: '4px', overflow: 'hidden' }}>
        <div style={{ maxHeight: '480px', overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead style={{ position: 'sticky', top: 0, background: '#f5f7fa', zIndex: 1 }}>
              <tr>
                <th style={{ ...th, width: '32px' }}>
                  <input type="checkbox" checked={todasFiltradasSeleccionadas} onChange={toggleSeleccionarTodas}
                    disabled={filtradas.length === 0} style={{ cursor: filtradas.length === 0 ? 'default' : 'pointer' }} />
                </th>
                <th style={th}>Fecha</th>
                <th style={th}>Comprobante</th>
                <th style={th}>Cliente</th>
                <th style={th}>Estado</th>
                <th style={{ ...th, textAlign: 'right' }}>Total $</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} style={{ ...td, textAlign: 'center', color: '#3e4c59', padding: '24px' }}>Cargando facturas…</td></tr>
              )}
              {!loading && (error || aviso) && (
                <tr><td colSpan={6} role={error ? 'alert' : undefined} style={{ ...td, textAlign: 'center', color: error ? '#7a1b13' : '#3e4c59', padding: '24px' }}>{error ? 'No se pudieron cargar las facturas. Probá de nuevo.' : aviso}</td></tr>
              )}
              {!loading && !error && !aviso && filtradas.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ ...td, textAlign: 'center', color: '#3e4c59', padding: '32px', borderBottom: 'none' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <IconReceipt size={26} />
                      No hay facturas con este filtro.
                    </div>
                  </td>
                </tr>
              )}
              {!loading && filtradas.map(factura => (
                <tr
                  key={factura.id}
                  style={{ cursor: 'pointer', transition: 'background 0.12s', background: seleccionadas.has(factura.id) ? 'rgba(15,35,54,0.06)' : 'transparent' }}
                  onMouseEnter={(e) => { if (!seleccionadas.has(factura.id)) e.currentTarget.style.background = 'rgba(15,35,54,0.04)'; }}
                  onMouseLeave={(e) => { if (!seleccionadas.has(factura.id)) e.currentTarget.style.background = 'transparent'; }}
                >
                  <td style={td} onClick={(e) => { e.stopPropagation(); toggleSeleccion(factura); }}>
                    <input type="checkbox" checked={seleccionadas.has(factura.id)} onChange={() => toggleSeleccion(factura)} />
                  </td>
                  <td style={td} onClick={() => onSelectFactura(factura)}>{new Date(factura.fecha).toLocaleDateString('es-AR')}</td>
                  <td style={{ ...td, color: '#0f2336', fontWeight: 600 }} onClick={() => onSelectFactura(factura)}>{formatearComprobante(factura.tipo, factura.numero)}</td>
                  <td style={{ ...td, fontWeight: 600 }} onClick={() => onSelectFactura(factura)}>{factura.clienteNombre}</td>
                  <td style={td} onClick={() => onSelectFactura(factura)}>
                    {factura.anulada
                      ? <span style={{ display: 'inline-block', padding: '2px 9px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 700, background: '#fdecea', color: '#7a1b13', border: '1px solid #e0928a' }}>ANULADA</span>
                      : <span style={{ color: '#3e4c59' }}>Emitida</span>}
                  </td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 600, textDecoration: factura.anulada ? 'line-through' : 'none' }} onClick={() => onSelectFactura(factura)}>{formatCurrency(factura.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Paginación: la hace la base, de a 50 */}
      {(filtradas.length > 0 || pagina > 0) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '12px', fontSize: '0.9rem', color: '#3e4c59' }}>
          <span>
            {total != null ? `${total.toLocaleString('es-AR')} factura${total !== 1 ? 's' : ''} · ` : ''}página {paginaSegura}
            {seleccionadas.size > 0 && ` · ${seleccionadas.size} seleccionada${seleccionadas.size !== 1 ? 's' : ''}`}
          </span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button type="button" className="fz-btn fz-btn--sec" onClick={onAnterior} disabled={pagina === 0}>‹ Anterior</button>
            <button type="button" className="fz-btn fz-btn--sec" onClick={onSiguiente} disabled={!haySiguiente}>Siguiente ›</button>
          </div>
        </div>
      )}

      {showPrint && (
        <PrintDocument
          data={{
            facturas: facturasSeleccionadas.map(f => ({ ...f, numeroFormateado: formatearComprobante(f.tipo, f.numero) })),
            total: totalSeleccionado,
          }}
          type="facturasResumen"
          onClose={() => setShowPrint(false)}
        />
      )}
    </div>
  );
}
