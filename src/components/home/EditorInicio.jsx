// Editor del Inicio: cambia los bloques de botones y muestra cómo van a quedar.
import { useState } from 'react';
import {
  idDe, normalizar, moverAlBloque, moverEnBloque, ocultar, renombrarBloque,
  agregarBloque, borrarBloque, moverBloque,
} from '../../config/homeSecciones';
import './editor.css';

const EditorInicio = ({ catalogo, inicial, alGuardar, alCancelar, alRestaurar, vistaPrevia }) => {
  const [d, setD] = useState(() => normalizar(inicial, catalogo));
  const [estado, setEstado] = useState(null); // null | 'guardando' | 'error'
  const [confirmando, setConfirmando] = useState(false);
  const item = (id) => catalogo.find((it) => idDe(it) === id);
  const cambiar = (fn) => (...args) => setD((actual) => fn(actual, ...args));

  const nuevaClave = () => `fila-${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`;

  const guardar = async () => {
    setEstado('guardando');
    try { await alGuardar(d); } catch { setEstado('error'); }
  };
  const restaurar = async () => {
    setEstado('guardando');
    try { await alRestaurar(); } catch { setEstado('error'); }
  };

  return (
    <div className="editor-inicio">
      <div className="editor-barra">
        <h2>Editar inicio</h2>
        <p>Armá las filas como las usa tu gente. Los cambios se ven para todos cuando apretás Guardar.</p>
        <div className="editor-barra-botones">
          <button type="button" className="editor-primario" onClick={guardar} disabled={estado === 'guardando'}>
            {estado === 'guardando' ? 'Guardando…' : 'Guardar'}
          </button>
          <button type="button" onClick={alCancelar} disabled={estado === 'guardando'}>Cancelar</button>
          {!confirmando ? (
            <button type="button" onClick={() => setConfirmando(true)}>Volver a lo original</button>
          ) : (
            <span role="alert" className="editor-confirmar">
              ¿Borrar tus cambios y dejar el inicio como venía?
              <button type="button" className="editor-peligro" onClick={restaurar}>Sí, volver</button>
              <button type="button" onClick={() => setConfirmando(false)}>No</button>
            </span>
          )}
        </div>
        {estado === 'error' && <p role="alert" className="editor-error">No se pudo guardar. Revisá la conexión y probá de nuevo.</p>}
      </div>

      {d.bloques.map((b, bi) => (
        <section key={b.clave} className="editor-fila" aria-label={`Fila ${b.titulo || 'sin nombre'}`}>
          <div className="editor-fila-cabecera">
            <label>
              <span>Nombre de la fila</span>
              <input type="text" value={b.titulo} maxLength={40} onChange={(e) => cambiar(renombrarBloque)(b.clave, e.target.value)} />
            </label>
            <button type="button" disabled={bi === 0} aria-label={`Subir la fila ${b.titulo}`} onClick={() => cambiar(moverBloque)(b.clave, -1)}>↑</button>
            <button type="button" disabled={bi === d.bloques.length - 1} aria-label={`Bajar la fila ${b.titulo}`} onClick={() => cambiar(moverBloque)(b.clave, 1)}>↓</button>
            <button type="button" className="editor-peligro" onClick={() => cambiar(borrarBloque)(b.clave)}>Borrar fila</button>
          </div>
          {b.ids.length === 0 && <p className="editor-vacia">Fila vacía: no se muestra en el inicio hasta que le pongas botones.</p>}
          <ul className="editor-botones">
            {b.ids.map((id, i) => (
              <li key={id}>
                <strong>{item(id).label}</strong>
                <span className="editor-acciones">
                  <button type="button" disabled={i === 0} aria-label={`Mover ${item(id).label} a la izquierda`} onClick={() => cambiar(moverEnBloque)(id, -1)}>←</button>
                  <button type="button" disabled={i === b.ids.length - 1} aria-label={`Mover ${item(id).label} a la derecha`} onClick={() => cambiar(moverEnBloque)(id, 1)}>→</button>
                  {d.bloques.length > 1 && (
                    <select aria-label={`Pasar ${item(id).label} a otra fila`} value="" onChange={(e) => e.target.value && cambiar(moverAlBloque)(id, e.target.value)}>
                      <option value="">Pasar a…</option>
                      {d.bloques.filter((x) => x.clave !== b.clave).map((x) => <option key={x.clave} value={x.clave}>{x.titulo || 'Sin nombre'}</option>)}
                    </select>
                  )}
                  <button type="button" aria-label={`Ocultar ${item(id).label}`} onClick={() => cambiar(ocultar)(id)}>Ocultar</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <button type="button" className="editor-agregar" onClick={() => cambiar(agregarBloque)(nuevaClave())}>+ Agregar fila</button>

      <section className="editor-fila editor-ocultos" aria-label="Botones ocultos">
        <h3>Botones ocultos</h3>
        {d.ocultos.length === 0 && <p className="editor-vacia">No hay botones ocultos.</p>}
        <ul className="editor-botones">
          {d.ocultos.map((id) => (
            <li key={id}>
              <strong>{item(id).label}</strong>
              <span className="editor-acciones">
                {d.bloques.length > 0 ? (
                  <select aria-label={`Mostrar ${item(id).label} en una fila`} value="" onChange={(e) => e.target.value && cambiar(moverAlBloque)(id, e.target.value)}>
                    <option value="">Mostrar en…</option>
                    {d.bloques.map((x) => <option key={x.clave} value={x.clave}>{x.titulo || 'Sin nombre'}</option>)}
                  </select>
                ) : <small>Primero agregá una fila.</small>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="editor-vista">
        <h3>Así queda</h3>
        {vistaPrevia(d)}
      </div>
    </div>
  );
};

export default EditorInicio;
