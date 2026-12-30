// Una sola ventana del buscador para toda la app. Se abre con la lupita de la barra o con Ctrl + K.
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAcceso } from '../../contexts/FirebaseContext';
import { EVENTO_BUSCADOR } from './abrirBuscador';
import { llevar } from './llevar';

// El árbol y la ventana se bajan recién cuando se abre por primera vez.
const VentanaBuscador = lazy(() => import('./VentanaBuscador'));

// Pantallas del celular del operario, del chofer y de los gerentes: simples, sin nada más.
const SIN_BUSCADOR = ['/operario', '/chofer', '/celu', '/pantalla'];

// Gestión semanal lee la solapa de la dirección: se entra directo en ella, porque cambiarla mientras la
// pantalla todavía entra animada puede dejar el contenido en blanco.
const direccion = ({ ruta, ir = [] }) => {
  const solapa = ruta === '/gestion-semanal' && /^semana-(?!form-)(.+)$/.exec(ir[0] || '')?.[1];
  return solapa ? `${ruta}?tab=${solapa}` : ruta;
};

const BuscadorAcciones = () => {
  const [abierto, setAbierto] = useState(false);
  const acceso = useAcceso();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const apagado = SIN_BUSCADOR.includes(pathname);

  useEffect(() => {
    if (apagado) return undefined;
    const abrir = () => setAbierto(true);
    const tecla = (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setAbierto((v) => !v); }
    };
    window.addEventListener(EVENTO_BUSCADOR, abrir);
    window.addEventListener('keydown', tecla);
    return () => {
      window.removeEventListener(EVENTO_BUSCADOR, abrir);
      window.removeEventListener('keydown', tecla);
    };
  }, [apagado]);

  const cerrar = useCallback(() => setAbierto(false), []);
  const elegir = useCallback((entrada) => {
    setAbierto(false);
    // Si ya está en esa pantalla no se vuelve a abrir: lo que tenga a medio cargar queda como estaba.
    if (pathname !== entrada.ruta && !(entrada.ruta === '/mi-reparto' && pathname === '/reparto')) navigate(direccion(entrada));
    llevar(entrada.ir);
  }, [navigate, pathname]);

  if (!abierto || apagado) return null;
  return <Suspense fallback={null}><VentanaBuscador acceso={acceso} onElegir={elegir} onCerrar={cerrar} /></Suspense>;
};

export default BuscadorAcciones;
