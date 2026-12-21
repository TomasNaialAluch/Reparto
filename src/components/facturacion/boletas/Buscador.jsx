import { useId, useState } from 'react';

/**
 * Campo de búsqueda con lista de resultados (combobox accesible).
 * Flechas para moverse, Enter para elegir, Escape para cerrar.
 * `resultados` ya viene filtrado y corto; `renderItem` dibuja cada uno; `extra` es una opción final (p. ej. "Crear cliente").
 */
export default function Buscador({
  etiqueta, placeholder, ayuda, texto, onTexto, resultados, renderItem, onElegir,
  encabezado, extra, autoFocus = false, abiertoSinTexto = true, vacio = 'No hay coincidencias.',
}) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const opciones = extra ? [...resultados, extra] : resultados;
  const visible = abierto && (abiertoSinTexto || texto.trim()) && (opciones.length > 0 || texto.trim());

  const elegir = (i) => {
    const o = opciones[i];
    if (!o) return;
    if (o === extra) extra.onElegir();
    else onElegir(o);
    setAbierto(false);
    setActivo(0);
  };

  const teclas = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(a + 1, opciones.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { if (visible) { e.preventDefault(); elegir(activo); } }
    else if (e.key === 'Escape') { if (visible) { e.stopPropagation(); setAbierto(false); } }
  };

  return (
    <div className="nb-buscador">
      {etiqueta && <label htmlFor={`${id}-in`} className="nb-lbl">{etiqueta}</label>}
      <div className="nb-buscador-campo">
        <span className="nb-lupa" aria-hidden="true">⌕</span>
        <input
          id={`${id}-in`}
          role="combobox"
          aria-expanded={Boolean(visible)}
          aria-controls={`${id}-lista`}
          aria-activedescendant={visible && opciones[activo] ? `${id}-op-${activo}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          autoFocus={autoFocus}
          value={texto}
          placeholder={placeholder}
          onChange={(e) => { onTexto(e.target.value); setAbierto(true); setActivo(0); }}
          onFocus={() => setAbierto(true)}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
          onKeyDown={teclas}
        />
        {ayuda && <span className="nb-buscador-ayuda">{ayuda}</span>}
      </div>
      {visible && (
        <div className="nb-lista">
          {encabezado && <div className="nb-lista-grupo">{encabezado}</div>}
          <ul id={`${id}-lista`} role="listbox" aria-label={etiqueta || placeholder}>
            {resultados.length === 0 && <li className="nb-lista-vacio" role="presentation">{vacio}</li>}
            {opciones.map((o, i) => (
              <li
                key={o === extra ? '__extra' : (o.id ?? i)}
                id={`${id}-op-${i}`}
                role="option"
                aria-selected={i === activo}
                className={`${o === extra ? 'nb-lista-extra' : 'nb-lista-item'}${i === activo ? ' activo' : ''}`}
                onMouseDown={(e) => { e.preventDefault(); elegir(i); }}
                onMouseEnter={() => setActivo(i)}
              >
                {o === extra ? extra.texto : renderItem(o)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
