import { useDeferredValue, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buscarAccion, entradaPorId } from '../../utils/buscarAccion';
import { IconLupa } from './BotonBuscador';

const POR_VEZ = 8;
const TIPOS = [['', 'Todo'], ['hacer', 'Hacer'], ['ver', 'Ver'], ['pantalla', 'Pantallas']];
const ROTULO = { hacer: 'Hacer', ver: 'Ver', pantalla: 'Pantalla' };
const LS_ULTIMAS = 'mireparto_buscador_ultimas';
const MAX_ULTIMAS = 4;

const leerUltimas = () => { try { const v = JSON.parse(localStorage.getItem(LS_ULTIMAS)); return Array.isArray(v) ? v : []; } catch { return []; } };
const recordar = (id) => { try { localStorage.setItem(LS_ULTIMAS, JSON.stringify([id, ...leerUltimas().filter((x) => x !== id)].slice(0, MAX_ULTIMAS))); } catch { /* sin almacenamiento */ } };

const VentanaBuscador = ({ acceso, onElegir, onCerrar }) => {
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState('');
  const [cuantos, setCuantos] = useState(POR_VEZ);
  const [activa, setActiva] = useState(0);
  const ventana = useRef(null);
  const listaRef = useRef(null);
  const id = useId();
  const buscado = useDeferredValue(texto);
  const vacio = !buscado.trim();

  // showModal deja el teclado adentro, cierra con Escape y devuelve el foco a la lupita.
  // Va en useLayoutEffect para cerrar antes de que React la saque: si no, el foco se pierde.
  useLayoutEffect(() => {
    const d = ventana.current;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);

  const { resultados, seguro } = useMemo(() => buscarAccion(buscado, { acceso, tipo: tipo || undefined }), [buscado, tipo, acceso]);
  const ultimas = useMemo(() => (vacio && !tipo ? leerUltimas().map((x) => entradaPorId(x, acceso)).filter(Boolean) : []), [vacio, tipo, acceso]);
  const lista = useMemo(() => [...ultimas, ...resultados.filter((r) => !ultimas.includes(r))], [ultimas, resultados]);
  const visibles = lista.slice(0, cuantos);
  const quedan = lista.length - visibles.length;

  const empezar = () => { setCuantos(POR_VEZ); setActiva(0); listaRef.current?.scrollTo?.(0, 0); };
  const elegir = (entrada) => { if (!entrada) return; recordar(entrada.id); onElegir(entrada); };
  const mover = (n) => {
    const nueva = Math.min(Math.max(activa + n, 0), visibles.length - 1);
    setActiva(nueva);
    document.getElementById(`${id}-${nueva}`)?.scrollIntoView({ block: 'nearest' });
  };
  const tecla = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); mover(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1); }
    else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Con Enter apenas se termina de escribir, la lista puede estar una letra atrás: se busca de nuevo.
      elegir(texto === buscado ? visibles[activa] : buscarAccion(texto, { acceso, tipo: tipo || undefined }).resultados[0]);
    }
  };

  const titulo = (i) => {
    if (vacio) {
      if (ultimas.length && i === 0) return 'Lo último que buscaste';
      return i === ultimas.length ? 'Todo lo que podés hacer' : null;
    }
    return !seguro && i === 0 ? 'No encontré eso justo. Quizás buscabas:' : null;
  };

  return (
    <dialog ref={ventana} className="buscador" aria-label="Buscar qué hacer" onCancel={(e) => { e.preventDefault(); onCerrar(); }}
      onClick={(e) => { if (e.target === ventana.current) onCerrar(); }}>
      <div className="buscador__caja">
        <div className="buscador__campo">
          <IconLupa size={20} />
          <input type="text" role="combobox" aria-expanded="true" aria-controls={`${id}-lista`} aria-autocomplete="list"
            aria-activedescendant={visibles.length ? `${id}-${activa}` : undefined} aria-label="Qué querés hacer"
            placeholder="¿Qué querés hacer? Por ejemplo: factura nueva" autoFocus autoComplete="off" spellCheck="false" maxLength={120}
            value={texto} onChange={(e) => { setTexto(e.target.value); empezar(); }} onKeyDown={tecla} />
          <button type="button" className="buscador__cerrar" onClick={onCerrar} aria-label="Cerrar el buscador">×</button>
        </div>
        <div className="buscador__tipos" role="group" aria-label="Mostrar">
          {TIPOS.map(([k, t]) => (
            <button key={k} type="button" aria-pressed={tipo === k} onClick={() => { setTipo(k); empezar(); }}>{t}</button>
          ))}
        </div>
        <div className="buscador__lista" ref={listaRef}>
          <div role="listbox" id={`${id}-lista`} aria-label="Resultados">
            {visibles.map((r, i) => (
              <div key={r.id} role="presentation">
                {titulo(i) && <div className="buscador__titulo" role="presentation">{titulo(i)}</div>}
                <div id={`${id}-${i}`} role="option" aria-selected={i === activa} className="buscador__fila"
                  onMouseMove={() => { if (i !== activa) setActiva(i); }} onClick={() => elegir(r)}>
                  <span className="buscador__texto">
                    <strong>{r.nombre}</strong>
                    <small>{r.tipo === 'pantalla' ? r.que : <><b>{r.pantalla}</b>{r.que && ` · ${r.que}`}</>}</small>
                  </span>
                  <span className={`buscador__tipo buscador__tipo--${r.tipo}`}>{ROTULO[r.tipo]}</span>
                </div>
              </div>
            ))}
          </div>
          {!visibles.length && <p className="buscador__nada">No hay nada para mostrar con ese filtro.</p>}
          {quedan > 0 && <button type="button" className="buscador__mas" onClick={() => setCuantos((n) => n + POR_VEZ)}>Ver más ({quedan})</button>}
        </div>
        <div className="buscador__pie" aria-hidden="true"><span><kbd>↑</kbd> <kbd>↓</kbd> moverse</span><span><kbd>Enter</kbd> ir</span><span><kbd>Esc</kbd> cerrar</span></div>
        <div className="visually-hidden" role="status">{vacio ? '' : seguro ? `${lista.length} ${lista.length === 1 ? 'resultado' : 'resultados'}` : 'Sin resultado justo; se muestran los más parecidos'}</div>
      </div>
    </dialog>
  );
};

export default VentanaBuscador;
