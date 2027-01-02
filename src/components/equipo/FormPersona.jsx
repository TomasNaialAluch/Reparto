import React, { useId, useState } from 'react';
import { desdeDatos, faltaEnClave, faltaEnPersona, proponerUsuario, SEMANA, TRABAJOS } from './persona';
import './formPersona.css';

// Los datos de una persona del equipo para completar tocando. La clave se escribe solo acá: no va al chat, no la ve la IA y no
// queda guardada en el aparato. Quien lo usa la recibe aparte en `alGuardar(formulario, clave)`.

/** `modo`: 'nueva' (todo), 'editar' (sin usuario ni clave) o 'clave' (solo la clave). */
const FormPersona = ({ modo = 'nueva', inicial, trabajando, textoGuardar, alGuardar, alCancelar }) => {
  const id = useId();
  const [f, setF] = useState(() => inicial || desdeDatos());
  const [clave, setClave] = useState('');
  const [tocoUsuario, setTocoUsuario] = useState(!!inicial?.usuario && inicial.usuario !== proponerUsuario(inicial.nombre));
  const [falta, setFalta] = useState('');
  const poner = (cambios) => { setFalta(''); setF((p) => ({ ...p, ...cambios })); };
  const alternar = (k, v) => poner({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const guardar = (e) => {
    e.preventDefault();
    const problema = (modo !== 'clave' && faltaEnPersona(f, { nueva: modo === 'nueva' })) || (modo !== 'editar' && faltaEnClave(clave));
    setFalta(problema || '');
    if (!problema) alGuardar(f, clave);
  };
  return (
    <form className="fp" onSubmit={guardar} autoComplete="off">
      {modo !== 'clave' && (
        <label className="fp__campo">Nombre
          <input value={f.nombre} maxLength={60} autoComplete="off" onChange={(e) => poner({ nombre: e.target.value, ...(modo === 'nueva' && !tocoUsuario ? { usuario: proponerUsuario(e.target.value) } : {}) })} />
        </label>
      )}
      {modo === 'nueva' && (
        <label className="fp__campo">Usuario para entrar
          <input value={f.usuario} autoCapitalize="none" autoCorrect="off" spellCheck="false" autoComplete="off" onChange={(e) => { setTocoUsuario(true); poner({ usuario: e.target.value }); }} />
        </label>
      )}
      {modo !== 'editar' && (
        <label className="fp__campo">{modo === 'clave' ? 'Clave nueva' : 'Clave'}
          <input value={clave} autoCapitalize="none" autoCorrect="off" spellCheck="false" autoComplete="off" aria-describedby={`${id}c`} onChange={(e) => { setFalta(''); setClave(e.target.value); }} />
          <small id={`${id}c`}>8 letras o números, o más. Anotala: después no se puede ver.</small>
        </label>
      )}
      {modo !== 'clave' && (
        <>
          <fieldset className="fp__grupo"><legend>¿Qué va a hacer?</legend>
            {TRABAJOS.map(([k, nombre, que]) => (
              <label key={k} className="fp__tilde"><input type="checkbox" checked={f.permisos.includes(k)} onChange={() => alternar('permisos', k)} /><span><b>{nombre}</b><small>{que}</small></span></label>
            ))}
          </fieldset>
          <fieldset className="fp__grupo"><legend>¿Cuándo puede entrar?</legend>
            <label className="fp__tilde"><input type="checkbox" checked={f.conHorario} onChange={(e) => poner({ conHorario: e.target.checked })} /><span><b>Solo en su horario</b><small>Sin tildar, entra a cualquier hora</small></span></label>
            {f.conHorario && (
              <>
                <div className="fp__horas">
                  <label className="fp__campo">Desde<input type="time" value={f.desde} onChange={(e) => poner({ desde: e.target.value })} /></label>
                  <label className="fp__campo">Hasta<input type="time" value={f.hasta} onChange={(e) => poner({ hasta: e.target.value })} /></label>
                </div>
                <div className="fp__dias">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" aria-pressed={f.dias.includes(d)} onClick={() => alternar('dias', d)}>{SEMANA[d]}</button>)}
                </div>
              </>
            )}
          </fieldset>
        </>
      )}
      {falta && <p className="fp__falta" role="alert">{falta}</p>}
      <div className="fp__botones">
        <button type="submit" className="fp__ok" disabled={trabajando}>{trabajando ? 'Guardando…' : textoGuardar}</button>
        {alCancelar && <button type="button" className="fp__no" disabled={trabajando} onClick={alCancelar}>Cancelar</button>}
      </div>
    </form>
  );
};
export default FormPersona;
