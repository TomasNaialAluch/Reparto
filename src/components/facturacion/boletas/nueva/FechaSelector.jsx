import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

const aTexto = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const deTexto = (t) => { const [y, m, d] = String(t).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const corta = (t) => { const [y, m, d] = String(t).split('-'); return d ? `${d}/${m}/${y}` : ''; };

/**
 * Fecha con la estética de Facturación: botón con la fecha y un calendario propio (azul y dorado, esquinas rectas),
 * con atajos "Hoy" y "Ayer". Reemplaza al calendario del navegador, que no se puede estilizar.
 */
export default function FechaSelector({ id, valor, onCambiar, detalle }) {
  const [abierto, setAbierto] = useState(false);
  const [mes, setMes] = useState(() => { const d = deTexto(valor); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const caja = useRef(null);
  const cal = useRef(null);
  const [pos, setPos] = useState(null);
  const hoy = aTexto(new Date());
  const ayer = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return aTexto(d); })();

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (!caja.current?.contains(e.target) && !cal.current?.contains(e.target)) setAbierto(false); };
    const cerrar = () => setAbierto(false);
    window.addEventListener('resize', cerrar);
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setAbierto(false); } };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla, true);
    return () => { window.removeEventListener('resize', cerrar); document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla, true); };
  }, [abierto]);

  // El calendario se dibuja sobre toda la página (portal) para que la ventana no lo corte; abre abajo o, si no entra, arriba.
  const abrir = (e) => {
    const d = deTexto(valor);
    setMes(new Date(d.getFullYear(), d.getMonth(), 1));
    const r = e.currentTarget.getBoundingClientRect();
    const alto = 330;
    const top = r.bottom + 4 + alto > window.innerHeight ? Math.max(8, r.top - 4 - alto) : r.bottom + 4;
    setPos({ top, left: Math.min(r.left, window.innerWidth - 300) });
    setAbierto((v) => !v);
  };
  const elegir = (t) => { onCambiar(t); setAbierto(false); };
  const mover = (n) => setMes((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  // Celdas del mes, empezando el lunes
  const primero = (mes.getDay() + 6) % 7;
  const celdas = Array.from({ length: 42 }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i - primero + 1));
  const semanas = celdas.slice(35).every((d) => d.getMonth() !== mes.getMonth()) ? celdas.slice(0, 35) : celdas;

  return (
    <div className="nb-fechasel" ref={caja}>
      <button id={id} type="button" className="nb-fechasel-boton" aria-haspopup="dialog" aria-expanded={abierto} onClick={abrir}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="12" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M1.5 6h13M5 1v3M11 1v3" stroke="currentColor" strokeWidth="1.4" /></svg>
        <span className="nb-mono">{corta(valor)}</span>
        {detalle && <span className="nb-fechasel-detalle">{detalle}</span>}
      </button>
      {abierto && pos && createPortal(
        <div className="nb-cal" ref={cal} role="dialog" aria-label="Elegir fecha" style={{ top: pos.top, left: pos.left }}>
          <div className="nb-cal-cab">
            <button type="button" className="nb-cal-flecha" aria-label="Mes anterior" onClick={() => mover(-1)}>‹</button>
            <span>{MESES[mes.getMonth()]} {mes.getFullYear()}</span>
            <button type="button" className="nb-cal-flecha" aria-label="Mes siguiente" onClick={() => mover(1)}>›</button>
          </div>
          <div className="nb-cal-grilla" role="grid">
            {DIAS.map((d) => <span key={d} className="nb-cal-dia" role="columnheader">{d}</span>)}
            {semanas.map((d) => {
              const t = aTexto(d);
              const clases = ['nb-cal-celda'];
              if (d.getMonth() !== mes.getMonth()) clases.push('fuera');
              if (t === hoy) clases.push('hoy');
              if (t === valor) clases.push('elegido');
              return (
                <button key={t} type="button" className={clases.join(' ')} aria-label={`${d.getDate()} de ${MESES[d.getMonth()]}`}
                  aria-pressed={t === valor} onClick={() => elegir(t)}>
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <div className="nb-cal-pie">
            <button type="button" className="nb-cal-atajo" onClick={() => elegir(hoy)}>Hoy</button>
            <button type="button" className="nb-cal-atajo" onClick={() => elegir(ayer)}>Ayer</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
