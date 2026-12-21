/** Impresora chica (para los botones de imprimir tickets). */
const IconoImpresora = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M4 6V1.5h8V6" />
    <rect x="1.5" y="6" width="13" height="5.5" />
    <path d="M4 9.5h8v5H4z" fill="#fff" />
  </svg>
);

export default IconoImpresora;
