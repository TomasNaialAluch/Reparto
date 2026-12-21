// La ventana global: muestra la primera decisión de la cola, explica qué pide y deja resolverla ahí mismo.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDecisiones } from '../../contexts/decisionesContext';
import { explicarDecision, TIPOS_DECISION, validarRespuesta } from '../../utils/decisiones';
import './decisiones.css';

const Contenido = ({ decision, total, posicion, onResolver, onPosponer, onCancelar }) => {
  const [precio, setPrecio] = useState('');
  const [guardar, setGuardar] = useState(true);
  const [error, setError] = useState('');
  const e = explicarDecision(decision);
  const esPrecio = decision.tipo === TIPOS_DECISION.precio_faltante;

  useEffect(() => {
    const tecla = (ev) => { if (ev.key === 'Escape') onPosponer(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [onPosponer]);

  const aceptar = (ev) => {
    ev.preventDefault();
    const r = validarRespuesta(decision, { precio, guardarEnFicha: guardar });
    if (!r.ok) { setError(r.error); return; }
    onResolver(r.valor);
  };

  return (
    <form className="dec-ventana" role="dialog" aria-modal="true" aria-labelledby="dec-titulo" onSubmit={aceptar}>
      <header className="dec-cab">
        <span className="dec-sello">El bot necesita tu ayuda</span>
        {total > 1 && <span className="dec-cuenta">{posicion} de {total}</span>}
        <h2 id="dec-titulo">{e.titulo}</h2>
      </header>
      <div className="dec-cuerpo">
        <p className="dec-explica">{e.explicacion}</p>
        {e.filas.length > 0 && (
          <dl className="dec-filas">
            {e.filas.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
          </dl>
        )}
        {esPrecio && (
          <>
            <label className="dec-campo">
              <span>Precio por kilo</span>
              <span className="dec-precio">
                <b>$</b>
                <input autoFocus inputMode="decimal" value={precio} placeholder="12.500"
                  onChange={(ev) => { setPrecio(ev.target.value); setError(''); }} aria-invalid={!!error} />
              </span>
            </label>
            {error && <p className="dec-error" role="alert">{error}</p>}
            <label className="dec-check">
              <input type="checkbox" checked={guardar} onChange={(ev) => setGuardar(ev.target.checked)} />
              Guardarlo en la ficha de {decision.datos?.cliente || 'el cliente'} para la próxima
            </label>
          </>
        )}
      </div>
      <footer className="dec-pie">
        <button type="button" className="dec-sec" onClick={onPosponer}>Resolver después</button>
        <button type="button" className="dec-sec" onClick={onCancelar}>No hacer nada</button>
        <button type="submit" className="dec-ok">Confirmar</button>
      </footer>
    </form>
  );
};

export default function VentanaDecision() {
  const ctx = useDecisiones();
  if (!ctx) return null;
  const { cola, pospuestas, resolver, posponer, cancelar } = ctx;
  const activas = cola.filter((d) => !pospuestas.includes(d.id));
  const actual = activas[0];
  if (!actual) return null;
  return createPortal(
    <div className="dec-fondo">
      <Contenido key={actual.id} decision={actual} total={cola.length} posicion={cola.length - activas.length + 1}
        onResolver={(r) => resolver(actual.id, r)} onPosponer={() => posponer(actual.id)} onCancelar={() => cancelar(actual.id)} />
    </div>,
    document.body
  );
}
