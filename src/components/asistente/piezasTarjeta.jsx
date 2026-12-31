import React from 'react';
import { Aviso } from './cajas';

// Lo que tienen en común todas las tarjetas que se confirman: botones, cierre y error.

export const Botones = ({ estado, puede, onConfirmar, onCancelar, textoConfirmar = 'Confirmar', onCambiar }) => (
  <div className="as-botones">
    <button type="button" className="as-btn as-btn--ok" disabled={!puede || estado === 'trabajando'} onClick={onConfirmar}>
      {estado === 'trabajando' ? 'Guardando…' : textoConfirmar}
    </button>
    {onCambiar && <button type="button" className="as-btn as-btn--no" disabled={estado === 'trabajando'} onClick={onCambiar}>Cambiar</button>}
    <button type="button" className="as-btn as-btn--no" disabled={estado === 'trabajando'} onClick={onCancelar}>Cancelar</button>
  </div>
);

export const Final = ({ texto }) => <div className="as-final">{texto}</div>;
export const ErrorAccion = ({ estado, error }) => (estado === 'error' ? <Aviso rojo>No se pudo aplicar{error ? `: ${error}` : ''}</Aviso> : null);
