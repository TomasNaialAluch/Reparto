// Piezas de las pantallas de trabajo en el celular (operario y chofer). Pocas y grandes.
import LogoTrinidad from '../marca/LogoTrinidad';
import './celu.css';

/** Con `alVolver` muestra el botón Volver; si no, el logo (que para un gerente lleva al inicio). */
export function Pantalla({ titulo, alVolver, children }) {
  return (
    <div className="ce">
      <header className="ce-cabeza">
        {alVolver ? <button type="button" className="ce-volver" onClick={alVolver}>‹ Volver</button> : <LogoTrinidad />}
        <h1>{titulo}</h1>
      </header>
      <main className="ce-cuerpo">{children}</main>
    </div>
  );
}

export const Boton = ({ clase = '', ...resto }) => <button type="button" className={`ce-boton ${clase}`} {...resto} />;

/** Dos opciones grandes, una elegida: [[clave, texto], …] */
export const Dos = ({ opciones, valor, alElegir }) => (
  <div className="ce-dos">
    {opciones.map(([k, t]) => <button key={k} type="button" aria-pressed={valor === k} onClick={() => alElegir(k)}>{t}</button>)}
  </div>
);

/** Los que siguen de una lista larga: un solo botón en vez de números de página. */
export const VerMas = ({ quedan, alVer }) => (quedan > 0 ? <Boton clase="chico" onClick={alVer}>Ver más (quedan {quedan})</Boton> : null);

export const Numero = ({ etiqueta, unidad, antes, valor, alCambiar, alAceptar }) => (
  <label className="ce-numero">
    {antes}
    <input inputMode="decimal" autoComplete="off" autoFocus value={valor} aria-label={etiqueta}
      onChange={(e) => alCambiar(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') alAceptar(); }} />
    {unidad}
  </label>
);
