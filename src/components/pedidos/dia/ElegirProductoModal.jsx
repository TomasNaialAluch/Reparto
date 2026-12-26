// Elegir el producto de un renglón que no se reconoció: botón que abre una ventana con buscador y filtros
// (en vez de un desplegable con toda la lista).
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { buscarProductos } from '../../../utils/buscarClientes';
import { precioKgDe } from '../../../utils/datosFiscales';
import './elegirProducto.css';

const pesos = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

function Ventana({ texto, productos, candidatos, cliente, onElegir, onCerrar }) {
  const [q, setQ] = useState('');
  const hayCand = candidatos.length > 0;
  const [filtro, setFiltro] = useState(hayCand ? 'sugeridos' : 'todos'); // 'sugeridos' | 'ficha' | 'todos'
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onCerrar(); } };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, [onCerrar]);
  const base = useMemo(() => {
    if (filtro === 'sugeridos') return productos.filter((p) => candidatos.includes(p.id));
    if (filtro === 'ficha') return productos.filter((p) => cliente && precioKgDe(cliente, p.id) != null);
    return productos;
  }, [filtro, productos, candidatos, cliente]);
  const lista = useMemo(() => buscarProductos(base, q, 200), [base, q]);
  const filtros = [
    ...(hayCand ? [['sugeridos', 'Sugeridos']] : []),
    ...(cliente ? [['ficha', 'Con precio en su ficha']] : []),
    ['todos', 'Todos'],
  ];
  return createPortal(
    <div className="ep-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="ep" role="dialog" aria-modal="true" aria-label={`Elegir el producto de "${texto}"`}>
        <header className="ep-cab"><h2>¿Qué producto es "{texto}"?</h2><button type="button" onClick={onCerrar}>Cerrar</button></header>
        <div className="ep-cuerpo">
          <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escribí para buscar el producto" aria-label="Buscar producto" />
          <div className="ep-filtros" role="group" aria-label="Filtros">
            {filtros.map(([k, t]) => <button key={k} type="button" className={filtro === k ? 'on' : ''} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>)}
          </div>
          <ul className="ep-lista">
            {lista.map((p) => {
              const precio = cliente ? precioKgDe(cliente, p.id) : null;
              return (
                <li key={p.id}><button type="button" onClick={() => onElegir(p.id)}>
                  <span>{p.descripcion}</span>
                  {cliente && <small>{precio != null ? `$ ${pesos(precio)} en su ficha` : 'sin precio en su ficha'}</small>}
                </button></li>
              );
            })}
            {lista.length === 0 && <li className="ep-nada">Ningún producto coincide.{filtro !== 'todos' && <> <button type="button" className="ep-link" onClick={() => setFiltro('todos')}>Ver todos</button></>}</li>}
          </ul>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function ElegirProducto({ texto, productos, candidatos = [], cliente = null, onElegir }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className="ep-boton" onClick={() => setAbierto(true)} aria-label={`Elegir el producto de "${texto}"`}>¿Qué producto es "{texto}"? <span aria-hidden="true">▾</span></button>
      {abierto && <Ventana texto={texto} productos={productos} candidatos={candidatos} cliente={cliente}
        onElegir={(id) => { setAbierto(false); onElegir(id); }} onCerrar={() => setAbierto(false)} />}
    </>
  );
}
