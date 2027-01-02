import { useState } from 'react';
import { HORA, traerNoticias } from './datos';
import { useCadaTanto } from './useCadaTanto';

const TEMAS = [['carne', 'Carne'], ['mercado', 'Mercado'], ['politica', 'Política']];
const EN_TODO = 2; // en "Todo" se ven las últimas de cada tema; el resto, al elegir el tema

const hace = (fecha, ahora) => {
  const horas = Math.floor((ahora - fecha) / HORA);
  if (horas < 1) return 'recién';
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? 'hace 1 día' : `hace ${dias} días`;
};

export const NoticiasVista = ({ dato, estado, ahora, inicial = 'todo' }) => {
  const [tema, setTema] = useState(inicial);
  const grupos = TEMAS.filter(([t]) => dato?.temas?.[t]?.length);
  const elegido = grupos.some(([t]) => t === tema) ? tema : 'todo';
  const visibles = grupos.filter(([t]) => elegido === 'todo' || t === elegido);
  return (
    <section className="widget" aria-label="Noticias">
      <div className="widget-titulo">Noticias</div>
      {!grupos.length ? (
        <p className="widget-nota" role="status">{estado === 'cargando' ? 'Cargando las noticias…' : 'Todavía no hay noticias para mostrar.'}</p>
      ) : (
        <>
          <div className="widget-filtros" role="group" aria-label="Tema de las noticias">
            {[['todo', 'Todo'], ...grupos].map(([t, nombre]) => (
              <button key={t} type="button" aria-pressed={elegido === t} onClick={() => setTema(t)}>{nombre}</button>
            ))}
          </div>
          {visibles.map(([t, nombre]) => (
            <div key={t} className="widget-tema">
              {elegido === 'todo' && <h3>{nombre}</h3>}
              <ul>
                {dato.temas[t].slice(0, elegido === 'todo' ? EN_TODO : undefined).map((n) => (
                  <li key={n.id}>
                    <a href={n.link} target="_blank" rel="noreferrer" title={n.titulo}>
                      <span className="widget-titular">{n.titulo}</span>
                      <small>{n.fuente} · {hace(n.fecha, ahora)}</small>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
};

const WidgetNoticias = () => <NoticiasVista {...useCadaTanto(traerNoticias, HORA / 2)} ahora={Date.now()} />;
export default WidgetNoticias;
