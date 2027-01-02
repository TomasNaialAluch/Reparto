// Trae algo al abrir y lo renueva cada tanto, solo con la página a la vista. Si falla, queda lo último que se trajo.
import { useEffect, useState } from 'react';

/** `traer` tiene que ser una función fija (definida fuera del componente). Devuelve { dato, estado: 'cargando' | 'listo' | 'error' }. */
export const useCadaTanto = (traer, cada) => {
  const [r, setR] = useState({ dato: null, estado: 'cargando' });
  useEffect(() => {
    let vigente = true;
    let ultima = 0;
    const ir = async () => {
      if (document.hidden || Date.now() - ultima < cada) return;
      ultima = Date.now();
      try {
        const dato = await traer();
        if (vigente) setR({ dato, estado: 'listo' });
      } catch {
        if (vigente) setR((a) => (a.dato ? a : { dato: null, estado: 'error' }));
      }
    };
    ir();
    const id = setInterval(ir, 60e3);
    document.addEventListener('visibilitychange', ir);
    return () => { vigente = false; clearInterval(id); document.removeEventListener('visibilitychange', ir); };
  }, [traer, cada]);
  return r;
};
