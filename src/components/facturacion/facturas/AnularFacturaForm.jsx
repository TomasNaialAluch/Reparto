import { useState } from 'react';
import { formatCurrency } from '../../../utils/money';
import { formatearComprobante } from '../constants';
import { errorMotivo } from '../../../utils/anulacion';

/** Anular = nota de crédito. Pide motivo y una confirmación explícita; la factura no se borra. */
export default function AnularFacturaForm({ factura, onAnular, onCancelar }) {
  const [motivo, setMotivo] = useState('');
  const [entiendo, setEntiendo] = useState(false);
  const [anulando, setAnulando] = useState(false);
  const [error, setError] = useState('');
  const problema = errorMotivo(motivo);

  const confirmar = async () => {
    setAnulando(true); setError('');
    try { await onAnular(motivo); } catch (e) { setError(e.message || 'No se pudo anular. Probá de nuevo.'); setAnulando(false); }
  };

  return (
    <div className="fz-pagina">
      <div className="fz-aviso" role="alert" style={{ borderLeftColor: '#b42318', background: '#fdecea', color: '#7a1b13', marginTop: 0 }}>
        <strong>Vas a anular {formatearComprobante(factura.tipo, factura.numero)}</strong> de {factura.clienteNombre} por {formatCurrency(factura.total)}.
        Se emite una nota de crédito y la factura queda marcada como ANULADA. No se puede deshacer. Las boletas de venta de esta factura vuelven a quedar sin facturar.
      </div>
      <label htmlFor="fz-motivo" className="fz-lbl" style={{ display: 'block' }}>Motivo de la anulación (obligatorio)</label>
      <textarea id="fz-motivo" rows={3} className="fz-input" style={{ width: '100%' }} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: error en el precio de la nalga" />
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 12, padding: 10, border: '1px solid #7b8794', background: '#f8fafc' }}>
        <input type="checkbox" checked={entiendo} onChange={(e) => setEntiendo(e.target.checked)} style={{ width: 20, height: 20, marginTop: 2 }} />
        <span>Entiendo que la anulación no se puede deshacer.</span>
      </label>
      {error && <div className="fz-aviso" role="alert" style={{ borderLeftColor: '#b42318', background: '#fdecea', color: '#7a1b13' }}>{error}</div>}
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="fz-btn fz-btn--sec" onClick={onCancelar} disabled={anulando}>Volver</button>
        <button type="button" className="fz-btn" style={{ background: '#b42318', borderColor: '#b42318' }} disabled={!entiendo || !!problema || anulando} onClick={confirmar}>
          {anulando ? 'Anulando…' : 'Anular factura'}
        </button>
      </div>
    </div>
  );
}
