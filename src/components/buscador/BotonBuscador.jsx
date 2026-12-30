import { abrirBuscador } from './abrirBuscador';
import './buscador.css';

export const IconLupa = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" />
  </svg>
);

/** La lupita de la barra de arriba. `texto`: además del dibujo, un rótulo (en el Inicio, que no tiene barra). */
const BotonBuscador = ({ className = '', texto }) => (
  <button type="button" className={`buscador-lupa${texto ? ' buscador-lupa--texto' : ''} ${className}`} onClick={abrirBuscador}
    aria-label="Buscar qué hacer" aria-haspopup="dialog" title="Buscar qué hacer (Ctrl + K)">
    <IconLupa size={texto ? 18 : 22} />
    {texto && <span>{texto}</span>}
  </button>
);

export default BotonBuscador;
