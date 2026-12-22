import { formatCurrency } from '../../../../utils/money';

/** Abajo: qué falta para guardar, Cancelar y Guardar con el total. */
export default function PieBoleta({ falta, error, total, guardando, onCancelar, onGuardar, editando = false }) {
  return (
    <div className="nb-pie">
      {(error || falta) && <div className="nb-falta" role={error ? 'alert' : 'status'}>{error || falta}</div>}
      <button type="button" className="fz-btn fz-btn--sec nb-cancelar" onClick={onCancelar}>Cancelar</button>
      <button type="button" className="fz-btn nb-guardar" onClick={onGuardar} disabled={guardando || Boolean(falta)}>
        {guardando ? 'Guardando…' : <>{editando ? 'Guardar cambios' : 'Guardar boleta'} <span className="nb-mono">{formatCurrency(total)}</span></>}
      </button>
    </div>
  );
}
