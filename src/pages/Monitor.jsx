// El monitor del negocio (/pantalla). Hay uno solo y sirve para todo: decide qué se ve según la orden del gerente
// (ver utils/ordenPantalla.js) y hace el pase entre una cosa y la otra.
//  - planta: PantallaPlanta (pedidos y repartos). Un toque en cualquier lado pasa a publicidad, por si entra un cliente.
//  - lo demás (publicidad, boleta con voz, en negro): PantallaNegocio, que es lo que ve el cliente.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { avisarPresencia } from '../acciones/pantalla';
import { useOrdenPantalla } from '../hooks/usePantallaPlanta';
import { enviarEstadoPantalla } from '../hooks/usePantallaNegocio';
import { boletaVencida, LATIDO_MS } from '../utils/ordenPantalla';

// Se bajan solo en el monitor: las animaciones y las fotos no pesan en el resto de la página.
const PantallaNegocio = lazy(() => import('./PantallaNegocio'));
const PantallaPlanta = lazy(() => import('./PantallaPlanta'));

const Pase = motion.div;

// En esta compu queda anotado qué orden ya se atendió: al recargar no se vuelve a leer una boleta, ni vuelven los
// pedidos si alguien ya había tocado la pantalla para taparlos.
const CLAVE = 'pantalla-negocio:orden';
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}') || {}; } catch { return {}; } };
const anotar = (cambio) => { try { localStorage.setItem(CLAVE, JSON.stringify({ ...leer(), ...cambio })); } catch { /* sin lugar: se sigue igual */ } };

/** La orden, como la entiende PantallaNegocio. */
const estadoCliente = (orden) => {
  if (orden.modo === 'boleta' && !boletaVencida(orden)) return { modo: 'factura', factura: orden.factura, ...(orden.leer ? { leer: 'todo' } : { leer: 'nada' }) };
  if (orden.modo === 'apagada') return { modo: 'apagada' };
  // Si el gerente la pide, arranca por la presentación con voz; después sigue la rotación.
  if (orden.modo === 'publicidad') return { modo: 'presentacion' };
  return { modo: 'carrusel' };
};

/** Avisa que hay un monitor abierto, y que no se apague solo (si el navegador lo permite). */
const useMonitorPrendido = () => useEffect(() => {
  let traba = null;
  const avisar = () => avisarPresencia().catch(() => {});
  const pedir = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((t) => { traba = t; }).catch(() => {}); };
  avisar(); pedir();
  const id = setInterval(avisar, LATIDO_MS);
  document.addEventListener('visibilitychange', pedir);
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', pedir); traba?.release().catch(() => {}); };
}, []);

export default function Monitor() {
  const { orden, hoy, cortada } = useOrdenPantalla();
  const [tapada, setTapada] = useState(() => leer().tapada || '');
  const quieto = useReducedMotion();
  const atendida = useRef(leer().atendida || '');
  useMonitorPrendido();

  const planta = orden.modo === 'planta' && orden.id !== tapada;

  // Una sola vez por orden. Con la planta también: se saca la boleta que hubiera, así no aparece al volver.
  if (orden.id && atendida.current !== orden.id) {
    atendida.current = orden.id;
    anotar({ atendida: orden.id });
    enviarEstadoPantalla(estadoCliente(orden));
  }

  const tapar = useCallback(() => {
    if (!planta) return;
    anotar({ tapada: orden.id });
    setTapada(orden.id);
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  }, [planta, orden.id]);
  useEffect(() => {
    if (!planta) return undefined;
    window.addEventListener('keydown', tapar);
    return () => window.removeEventListener('keydown', tapar);
  }, [planta, tapar]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0a1824', overflow: 'hidden' }} onClick={tapar}>
      <AnimatePresence mode="wait" initial={false}>
        <Pase key={planta ? 'planta' : 'cliente'} style={{ position: 'absolute', inset: 0 }}
          initial={{ opacity: 0, y: quieto ? 0 : 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: quieto ? 0 : -40 }}
          transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }}>
          <Suspense fallback={null}>{planta ? <PantallaPlanta orden={orden} hoy={hoy} cortada={cortada} /> : <PantallaNegocio />}</Suspense>
        </Pase>
      </AnimatePresence>
    </div>
  );
}
