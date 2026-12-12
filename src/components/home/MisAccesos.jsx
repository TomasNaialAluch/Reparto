// "Mis accesos": botones del inicio que cada persona arma. Se guardan en el celular o la compu.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ACCESOS } from './accesos';
import './accesos.css';

const CLAVE = 'mis-accesos';
const leer = () => {
  try {
    const guardados = JSON.parse(localStorage.getItem(CLAVE) || '[]');
    return Array.isArray(guardados) ? guardados.filter((c) => ACCESOS.some((a) => a.clave === c)) : [];
  } catch { return []; }
};

const MisAccesos = () => {
  const [mios, setMios] = useState(leer);
  const [modo, setModo] = useState(null); // null | 'agregar' | 'editar'

  const guardar = (lista) => {
    setMios(lista);
    try { localStorage.setItem(CLAVE, JSON.stringify(lista)); } catch { /* sin almacenamiento */ }
  };
  const mover = (i, paso) => {
    const lista = [...mios];
    [lista[i], lista[i + paso]] = [lista[i + paso], lista[i]];
    guardar(lista);
  };
  const disponibles = ACCESOS.filter((a) => !mios.includes(a.clave));

  return (
    <div className="accesos">
      <div className="accesos-titulo">
        <span>Mis accesos</span>
        {mios.length > 0 && (
          <button type="button" onClick={() => setModo(modo === 'editar' ? null : 'editar')}>
            {modo === 'editar' ? 'Listo' : 'Editar'}
          </button>
        )}
      </div>

      <div className="accesos-grilla">
        {mios.map((clave, i) => {
          const a = ACCESOS.find((x) => x.clave === clave);
          const texto = <><strong>{a.titulo}</strong><small>{a.donde}</small></>;
          return modo === 'editar' ? (
            <div key={clave} className="accesos-boton">
              {texto}
              <span className="accesos-editar">
                <button type="button" disabled={i === 0} aria-label={`Subir ${a.titulo}`} onClick={() => mover(i, -1)}>↑</button>
                <button type="button" disabled={i === mios.length - 1} aria-label={`Bajar ${a.titulo}`} onClick={() => mover(i, 1)}>↓</button>
                <button type="button" onClick={() => guardar(mios.filter((c) => c !== clave))}>Quitar</button>
              </span>
            </div>
          ) : (
            <Link key={clave} to={a.path} className="accesos-boton">{texto}</Link>
          );
        })}
        <button type="button" className="accesos-boton accesos-sumar" aria-expanded={modo === 'agregar'} onClick={() => setModo(modo === 'agregar' ? null : 'agregar')}>
          {modo === 'agregar' ? 'Cerrar' : '+ Agregar acceso'}
        </button>
      </div>

      {modo === 'agregar' && (
        <div className="accesos-lista">
          {disponibles.map((a) => (
            <button key={a.clave} type="button" onClick={() => guardar([...mios, a.clave])}>
              <span>{a.titulo}</span><small>{a.donde}</small>
            </button>
          ))}
          {disponibles.length === 0 && <div style={{ padding: 10 }}>Ya agregaste todos.</div>}
        </div>
      )}
    </div>
  );
};

export default MisAccesos;
