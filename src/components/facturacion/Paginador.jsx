// Paginación de las listas de Facturación: « Anterior · Página 2 de 5 · Siguiente ».
// `usePaginas` lleva la cuenta; si la lista tiene más filas en la base que las cargadas, "Siguiente" pide otra tanda
// y avanza cuando llega (la cantidad de páginas aparece como "de 5 o más" hasta saber el final).
import { useEffect, useRef, useState } from 'react';

export const usePaginas = ({ cantidad, porPagina, hayMas = false, pedirMas, reinicio = '' }) => {
  const [pagina, setPagina] = useState(0);
  const esperando = useRef(false);
  const paginas = Math.max(1, Math.ceil(cantidad / porPagina));
  useEffect(() => { setPagina(0); esperando.current = false; }, [reinicio]);
  // Llegaron filas nuevas de la base mientras se esperaba la página siguiente.
  useEffect(() => {
    if (esperando.current && pagina < paginas - 1) { esperando.current = false; setPagina((p) => p + 1); }
  }, [paginas, pagina]);
  // Si la lista se achica (otro filtro, filas borradas), no se queda en una página que ya no existe.
  useEffect(() => { if (pagina > paginas - 1) setPagina(paginas - 1); }, [paginas, pagina]);
  const hayLocal = pagina < paginas - 1;
  const siguiente = () => {
    if (hayLocal) setPagina(pagina + 1);
    else if (hayMas && pedirMas) { esperando.current = true; pedirMas(); }
  };
  return {
    pagina, paginas, hayMas, hayLocal,
    desde: pagina * porPagina, hasta: (pagina + 1) * porPagina,
    anterior: () => setPagina(Math.max(0, pagina - 1)),
    siguiente, puedeSiguiente: hayLocal || hayMas,
  };
};

export default function Paginador({ pag, cantidad, nombre = 'filas' }) {
  if (cantidad === 0 || (pag.paginas <= 1 && !pag.hayMas)) return cantidad ? <div className="fz-mas"><span className="fz-suave">{cantidad} {nombre}</span></div> : null;
  const desde = pag.desde + 1;
  const hasta = Math.min(pag.hasta, cantidad);
  return (
    <nav className="fz-mas" aria-label="Páginas de la lista">
      <span className="fz-suave">{desde}–{hasta} de {cantidad}{pag.hayMas ? ' o más' : ''} {nombre}</span>
      <span className="fz-pag">
        <button type="button" className="fz-btn fz-btn--sec" onClick={pag.anterior} disabled={pag.pagina === 0}>‹ Anterior</button>
        <span className="fz-pag-n" aria-live="polite">Página {pag.pagina + 1} de {pag.paginas}{pag.hayMas ? ' o más' : ''}</span>
        <button type="button" className="fz-btn fz-btn--sec" onClick={pag.siguiente} disabled={!pag.puedeSiguiente}>Siguiente ›</button>
      </span>
    </nav>
  );
}
