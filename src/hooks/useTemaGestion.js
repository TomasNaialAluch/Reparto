// Mientras la pantalla está abierta, el <body> lleva la clase gx-tema: así las ventanas (que React-Bootstrap
// dibuja fuera de la pantalla) también toman la estética nueva de Gestion.css.
import { useEffect } from 'react';

export const useTemaGestion = () => {
  useEffect(() => {
    document.body.classList.add('gx-tema');
    return () => document.body.classList.remove('gx-tema');
  }, []);
};
