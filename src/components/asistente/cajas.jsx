import React from 'react';
import './asistente.css';
import { partirRespuesta } from './textoRespuesta';

// Piezas para mostrar datos en cajitas: el ojo reconoce rápido cliente, cortes, kilos, precios y totales.

/** Las fechas viajan como 2026-12-30: en pantalla van como se escriben acá, 30/12/2026. */
const conFechas = (v) => (typeof v === 'string' ? v.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1') : v);

export const Tarjeta = ({ tipo, resumen, estado = 'pendiente', children }) => (
  <div className={`as-tarjeta as-tarjeta--${estado === 'trabajando' ? 'pendiente' : estado}`}>
    <div className="as-tarjeta__cab">
      <div className="as-tarjeta__tipo">{tipo}</div>
      <div className="as-tarjeta__res">{conFechas(resumen)}</div>
    </div>
    <div className="as-tarjeta__cuerpo">{children}</div>
  </div>
);

export const Fila = ({ children }) => <div className="as-fila">{children}</div>;

export const Dato = ({ etiqueta, children, ancho, tono }) => (
  <div className={`as-dato${ancho ? ' as-dato--ancho' : ''}${tono ? ` as-dato--${tono}` : ''}`}>
    <span className="as-dato__et">{etiqueta}</span>
    <span className="as-dato__val">{conFechas(children)}</span>
  </div>
);

/** Un producto/corte en su cajita: nombre, y abajo kilos, precio y subtotal como mini cajas. */
export const Producto = ({ nombre, chips = [], subtotal, revisar }) => (
  <div className={`as-prod${revisar ? ' as-prod--revisar' : ''}`}>
    <div className="as-prod__nombre">{nombre}</div>
    <div className="as-prod__datos">
      {chips.map((c, i) => (c.campo ? <React.Fragment key={i}>{c.campo}</React.Fragment> : <span key={i} className={`as-chip${c.tono ? ` as-chip--${c.tono}` : ''}`}>{c.texto}</span>))}
      {subtotal !== undefined && subtotal !== null && <span className="as-chip as-chip--sub"><b>{subtotal}</b></span>}
    </div>
  </div>
);

export const Productos = ({ children }) => <div className="as-prods">{children}</div>;

export const Totales = ({ filas }) => (
  <div className="as-totales">
    {filas.map((f) => (
      <div key={f.etiqueta} className={`as-total${f.fuerte ? ' as-total--fuerte' : ''}`}>
        <span className="as-total__et">{f.etiqueta}</span>
        <span className="as-total__val">{f.valor}</span>
      </div>
    ))}
  </div>
);

export const Aviso = ({ children, rojo }) => <div className={`as-aviso${rojo ? ' as-aviso--rojo' : ''}`}>{children}</div>;

// ── Texto de las respuestas del chat: viñetas en cajitas, importes destacados ──

const PARTES = /(\*\*[^*]+\*\*|\$\s?\d[\d.]*(?:,\d+)?)/g;
const conFormato = (texto) => String(texto).split(PARTES).filter((p) => p !== '').map((p, i) => {
  if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <b key={i}>{p.slice(2, -2)}</b>;
  if (/^\$\s?\d/.test(p)) return <span key={i} className="as-dinero">{p}</span>;
  return <React.Fragment key={i}>{p}</React.Fragment>;
});

export const TextoRico = ({ texto }) => (
  <>
    {partirRespuesta(texto).map((b, i) => (b.tipo === 'parrafo'
      ? <p key={i} className="as-parrafo">{conFormato(b.texto)}</p>
      : (
        <div key={i} className="as-lista">
          {b.items.map((it, k) => {
            const m = /^\**([^:*]{1,40}?)\**:\s*(.+)$/.exec(it);
            return m
              ? <div key={k} className="as-caja"><span className="as-caja__et">{m[1]}</span><span className="as-caja__val">{conFormato(m[2])}</span></div>
              : <div key={k} className="as-caja"><span className="as-caja__val">{conFormato(it)}</span></div>;
          })}
        </div>
      )))}
  </>
);
