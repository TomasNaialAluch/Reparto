import { MAX_SEGUNDOS, reloj } from './grabacion';
import './voz.css';

// Lo que se ve mientras se graba. Chico en el chat de la compu; con `grande`, botones y letra para la app de gerentes.
export const IconMic = ({ lado = 20 }) => (
  <svg viewBox="0 0 24 24" width={lado} height={lado} aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V20H9.5a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2H13v-2.59A6 6 0 0 0 18 11.5Z" /></svg>
);

const TITULO = { pidiendo: 'Aceptá el permiso del micrófono', grabando: 'Te escucho…', lleno: 'Se cortó acá. ¿Lo mando?', interpretando: 'Escuchando tu audio…' };

/** `nota`: lo que devuelve useNotaDeVoz. Se muestra cuando nota.ocupado. */
const NotaDeVoz = ({ nota, grande = false, textoMandar = 'Mandar' }) => {
  const { estado, segundos, nivel, fallo, cancelar, mandar } = nota;
  const graba = estado === 'grabando';
  const falta = MAX_SEGUNDOS - Math.floor(segundos);
  return (
    <div className={`voz${grande ? ' voz--grande' : ''}`} role="group" aria-label="Nota de audio">
      <div className="voz__info">
        <span className={`voz__luz${graba ? ' voz__luz--viva' : ''}`} aria-hidden="true" />
        <span className="voz__texto" role={estado === 'fallo' ? 'alert' : 'status'}>{estado === 'fallo' ? fallo : graba && falta <= 15 ? `Quedan ${falta} segundos` : TITULO[estado]}</span>
        {estado !== 'pidiendo' && <span className="voz__reloj">{reloj(segundos)}<span className="voz__max"> / {reloj(MAX_SEGUNDOS)}</span></span>}
      </div>
      {(graba || estado === 'interpretando') && (
        <div className={`voz__barra${graba ? '' : ' voz__barra--espera'}`} aria-hidden="true"><span style={graba ? { transform: `scaleX(${Math.max(0.03, nivel)})` } : undefined} /></div>
      )}
      <div className="voz__botones">
        <button type="button" className="voz__no" onClick={cancelar}>Cancelar</button>
        {['grabando', 'lleno', 'fallo'].includes(estado) && <button type="button" className="voz__si" onClick={mandar}>{estado === 'fallo' ? 'Reintentar' : textoMandar}</button>}
      </div>
    </div>
  );
};

export default NotaDeVoz;
