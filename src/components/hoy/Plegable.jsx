// Bloque que se abre y se cierra; cada celular o compu recuerda cómo lo dejó.
import { useState } from 'react';

const leer = (clave) => { try { return localStorage.getItem(clave) === '1'; } catch { return false; } };

const Plegable = ({ clave, titulo, resumen, forzarAbierto = false, children }) => {
  const [abierto, setAbierto] = useState(() => forzarAbierto || leer(`hoja-${clave}`));
  const alternar = () => {
    setAbierto((v) => {
      try { localStorage.setItem(`hoja-${clave}`, v ? '0' : '1'); } catch { /* sin almacenamiento */ }
      return !v;
    });
  };

  return (
    <div className="hoy-plegable">
      <button type="button" data-ir={`hoy-${clave}`} className="hoy-plegable__boton" aria-expanded={abierto} onClick={alternar}>
        <span>{abierto ? '▾' : '▸'} {titulo}</span>
        {resumen && <small>{resumen}</small>}
      </button>
      {abierto && children}
    </div>
  );
};

export default Plegable;
