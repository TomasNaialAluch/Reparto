// Etiquetas de un contacto, como hashtags (#saavedra). Se pueden poner varias.
import { useState } from 'react';

const chip = { fontSize: '0.72rem', fontWeight: 600, padding: '2px 9px', borderRadius: '999px', background: '#eef3f6', color: '#3a5060', border: '1px solid #d3dde4' };
const limpiar = (t) => String(t).trim().replace(/^#+/, '').replace(/\s+/g, ' ');

/** Muestra las etiquetas como #hashtags. Si viene onClick, se pueden tocar (por ejemplo para buscar). */
export function Hashtags({ etiquetas = [], onClick }) {
  return etiquetas.map((t) => (onClick
    ? <button key={t} type="button" onClick={(e) => { e.stopPropagation(); onClick(t); }} style={{ ...chip, cursor: 'pointer' }} title={`Buscar #${t}`}>#{t}</button>
    : <span key={t} style={chip}>#{t}</span>));
}

/** Editor: se escribe y Enter (o coma) agrega; la x saca. `sugeridas` son etiquetas que ya existen en otros contactos. */
export function EditorEtiquetas({ valor = [], onChange, sugeridas = [], inputStyle }) {
  const [texto, setTexto] = useState('');
  const agregar = (t) => {
    const l = limpiar(t);
    if (l && !valor.some((v) => v.toLowerCase() === l.toLowerCase())) onChange([...valor, l]);
    setTexto('');
  };
  const faltan = sugeridas.filter((s) => !valor.some((v) => v.toLowerCase() === s.toLowerCase())).slice(0, 12);
  return (
    <div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: valor.length ? 6 : 0 }}>
        {valor.map((t) => (
          <span key={t} style={chip}>#{t}{' '}
            <button type="button" aria-label={`Sacar la etiqueta ${t}`} onClick={() => onChange(valor.filter((v) => v !== t))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#566069', padding: 0 }}>×</button>
          </span>
        ))}
      </div>
      <input
        type="text" style={inputStyle} value={texto} aria-label="Agregar etiqueta"
        placeholder="Escribí una etiqueta y Enter. Ej: Saavedra"
        onChange={(e) => (e.target.value.includes(',') ? e.target.value.split(',').forEach(agregar) : setTexto(e.target.value))}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(texto); } if (e.key === 'Backspace' && !texto && valor.length) onChange(valor.slice(0, -1)); }}
        onBlur={() => texto.trim() && agregar(texto)}
      />
      {faltan.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
          <span style={{ fontSize: '0.72rem', color: '#9ca3af' }}>Ya usadas:</span>
          {faltan.map((s) => <button key={s} type="button" onClick={() => agregar(s)} style={{ ...chip, cursor: 'pointer', background: '#fff' }}>+ #{s}</button>)}
        </div>
      )}
    </div>
  );
}
