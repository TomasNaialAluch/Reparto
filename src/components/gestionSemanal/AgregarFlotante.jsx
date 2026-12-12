import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { IconCheck } from './icons';

/**
 * Botón flotante "Agregar (N)". Aparece solo cuando el botón grande "Agregar Entrada"
 * quedó ABAJO de la pantalla (hay que scrollear) y se oculta apenas ese botón entra en pantalla.
 * Se ancla al borde derecho de la tarjeta del formulario (no al de la página) para no sacar
 * al usuario de lo que está cargando, y queda arriba del arco del FAB y de la navegación flotante.
 */
export default function AgregarFlotante({ btnRef, cardRef, cantidad = 0, onClick }) {
  const [visible, setVisible] = useState(false);
  const [derecha, setDerecha] = useState(16);

  useEffect(() => {
    const el = btnRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const obs = new IntersectionObserver(([entry]) => {
      const debajo = !entry.isIntersecting
        && entry.boundingClientRect.top > (entry.rootBounds?.bottom ?? window.innerHeight);
      setVisible(debajo);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [btnRef]);

  useEffect(() => {
    if (!visible) return undefined;
    const alinear = () => {
      const r = cardRef.current?.getBoundingClientRect();
      if (r) setDerecha(Math.max(8, document.documentElement.clientWidth - r.right + 12));
    };
    alinear();
    window.addEventListener('resize', alinear);
    window.addEventListener('scroll', alinear, { passive: true });
    return () => {
      window.removeEventListener('resize', alinear);
      window.removeEventListener('scroll', alinear);
    };
  }, [visible, cardRef]);

  if (!visible) return null;
  return createPortal(
    <button
      type="button"
      className="btn btn-success gs-agregar-flotante d-inline-flex align-items-center gap-2"
      style={{ right: derecha }}
      onClick={onClick}
    >
      <IconCheck size={16} /> Agregar{cantidad > 0 ? ` (${cantidad})` : ''}
    </button>,
    document.body
  );
}
