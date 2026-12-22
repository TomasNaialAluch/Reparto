// Ventana para confirmar anular o borrar una boleta. Pide el motivo (queda en el registro de actividad), salvo al borrar.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrency } from '../../../utils/money';

export default function ConfirmarBoletaModal({ boleta, titulo, explicacion, aviso, textoBoton, peligro = false, pedirMotivo = true, onConfirmar, onCerrar }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape' && !trabajando) onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [trabajando, onCerrar]);

  const confirmar = async () => {
    if (pedirMotivo && String(motivo).trim().length < 5) { setError('Escribí el motivo (al menos 5 letras): queda en el registro de actividad.'); return; }
    setTrabajando(true); setError('');
    try { await onConfirmar(motivo.trim()); onCerrar(true); } catch (e) { setError(e.message || 'No se pudo. Probá de nuevo.'); setTrabajando(false); }
  };

  return createPortal(
    <div className="cb-fondo">
      <div className={`cb${peligro ? ' cb--peligro' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby="cb-titulo">
        <h2 id="cb-titulo">{titulo}</h2>
        <p className="cb-boleta"><b>{boleta.clienteNombre}</b> · {formatCurrency(boleta.total)}</p>
        <p>{explicacion}</p>
        {aviso && <p className="cb-aviso">{aviso}</p>}
        {pedirMotivo && (<>
          <label className="cb-lbl" htmlFor="cb-motivo">Motivo</label>
          <input id="cb-motivo" autoFocus className="fz-input" value={motivo} onChange={(e) => { setMotivo(e.target.value); setError(''); }} placeholder="Por ejemplo: se cargó al cliente equivocado" />
        </>)}
        {error && <p className="cb-error" role="alert">{error}</p>}
        <div className="cb-pie">
          <button type="button" className="fz-btn fz-btn--sec" onClick={() => onCerrar()} disabled={trabajando}>Cancelar</button>
          <button type="button" autoFocus={!pedirMotivo} className={`fz-btn${peligro ? ' cb-btn-peligro' : ''}`} onClick={confirmar} disabled={trabajando}>{trabajando ? 'Un momento…' : textoBoton}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
