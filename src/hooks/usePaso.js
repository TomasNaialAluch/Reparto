import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

/**
 * En qué pantalla está, guardado en la dirección, para que el botón "atrás" del celular vuelva un paso en vez de salir.
 * `ir` avanza, `volver` retrocede y `cambiar` reemplaza la pantalla actual (después de guardar, para no volver a lo ya hecho).
 */
export const usePaso = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  return {
    paso: Object.fromEntries(params),
    ir: (p) => setParams(p, { state: { interno: true } }),
    cambiar: (p) => setParams(p, { replace: true, state: { interno: true } }),
    // Si se abrió la página directo en este paso no hay a dónde volver: va al principio.
    volver: () => (state?.interno ? navigate(-1) : setParams({}, { replace: true })),
  };
};
