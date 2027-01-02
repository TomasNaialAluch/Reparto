// La parte del panel que maneja el modo publicidad: voz, volumen, qué partes van y qué noticias.
import { useState } from 'react';
import { CADA_CUANTO, PARTES } from '../../utils/presentacion';
import { guardarNoticiasSacadas } from '../../acciones/pantalla';
import { useClimaYNoticias } from '../../hooks/usePublicidadDatos';
import { callar, decir } from './voz';

export default function PanelPublicidad({ ajustes, cambiar }) {
  const { noticias, ocultas } = useClimaYNoticias();
  const [error, setError] = useState('');
  const alternarNoticia = (id) => {
    setError('');
    guardarNoticiasSacadas(ocultas.includes(id) ? ocultas.filter((x) => x !== id) : [...ocultas, id])
      .catch(() => setError('No se pudo guardar. Probá de nuevo.'));
  };
  const volumen = Math.round(ajustes.volumen * 100);
  return (
    <section className="pc-caja">
      <h2 data-ir="pantalla-publicidad">3. Publicidad con voz</h2>
      <label className="pc-campo"><input type="checkbox" checked={ajustes.vozPublicidad} onChange={(e) => cambiar({ vozPublicidad: e.target.checked })} /> Que hable</label>
      <label className="pc-campo">Cada cuánto habla
        <select value={ajustes.cadaMin} disabled={!ajustes.vozPublicidad} onChange={(e) => cambiar({ cadaMin: Number(e.target.value) })}>
          {CADA_CUANTO.map(([m, texto]) => <option key={m} value={m}>{texto}</option>)}
        </select>
      </label>
      <p className="pc-nota">Entre una vez y otra se sigue viendo todo, en silencio y con el texto en pantalla. Estos ajustes quedan en esta compu: cambialos en la que está conectada al monitor, o pedíselo al asistente desde cualquier lado.</p>
      <label className="pc-campo">Volumen
        <input className="pc-volumen" type="range" min="0" max="100" step="5" value={volumen} onChange={(e) => cambiar({ volumen: Number(e.target.value) / 100 })} /> {volumen}%
        <button type="button" className="pc-btn pc-btn--sec" onClick={() => { callar(); decir('¡Gracias por venir!', { id: 'prueba', volumen: ajustes.volumen }); }}>Probar</button>
      </label>
      <h3 className="pc-sub">Qué se cuenta</h3>
      <div className="pc-checks">
        {PARTES.map((p) => (
          <label key={p.id}><input type="checkbox" checked={ajustes.partes[p.id]} onChange={(e) => cambiar({ partes: { ...ajustes.partes, [p.id]: e.target.checked } })} /> {p.titulo}
            {p.nota && !ajustes.partes[p.id] && <em>({p.nota})</em>}</label>
        ))}
      </div>
      <h3 className="pc-sub" data-ir="pantalla-noticias">Noticias de hoy</h3>
      {!noticias?.items?.length && <p className="pc-nota">Todavía no hay noticias preparadas.</p>}
      <ul className="pc-lista">
        {(noticias?.items || []).map((n) => {
          const fuera = ocultas.includes(n.id);
          return (
            <li key={n.id} className={fuera ? 'pc-fuera' : ''}>
              <span><b>{n.titulo}</b><br />{n.resumen} <a href={n.link} target="_blank" rel="noopener noreferrer">{n.fuente}</a></span>
              <button type="button" onClick={() => alternarNoticia(n.id)} aria-label={`${fuera ? 'Volver a poner' : 'Sacar'}: ${n.titulo}`}>{fuera ? 'Volver a poner' : 'Sacar'}</button>
            </li>
          );
        })}
      </ul>
      {error && <p className="pc-error" role="alert">{error}</p>}
    </section>
  );
}
