// Comunicación entre la ventana de control y la pantalla del cliente.
// Van por BroadcastChannel (ventanas del mismo navegador, sin servidor). Lo último enviado se guarda en el
// navegador de la compu para que la pantalla, si se abre o se recarga, arranque con lo que corresponde.
// Más adelante el programa de la compu puede mandar estos mismos mensajes: el formato no cambia.
import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { aplicarRemotos } from '../utils/pantallaRemota';
import {
  CANAL, CLAVE_ESTADO, CLAVE_AJUSTES, ESTADO_INICIAL,
  facturaVencida, normalizarAjustes, normalizarEstado,
} from '../utils/pantallaNegocio';

const CLAVE_REMOTOS = 'pantalla_remotos'; // hasta qué hora ya se aplicó lo que se cambió desde otro lado
const leer = (clave) => {
  try { return JSON.parse(window.localStorage.getItem(clave) || 'null'); } catch { return null; }
};
const guardar = (clave, valor) => {
  try { window.localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin espacio o bloqueado: se sigue sin guardar */ }
};

/** Manda un estado a la pantalla desde cualquier lugar (por ejemplo, el botón del comprobante). */
export const enviarEstadoPantalla = (estado) => {
  const completo = normalizarEstado({ ...estado, enviadoEn: Date.now() });
  guardar(CLAVE_ESTADO, completo);
  if (typeof BroadcastChannel !== 'undefined') {
    const canal = new BroadcastChannel(CANAL);
    canal.postMessage({ tipo: 'estado', estado: completo });
    canal.close();
  }
  return completo;
};

/** ¿Hay una pantalla del cliente abierta? Se le pregunta por el canal; si nadie contesta enseguida, no hay. */
export const hayPantallaAbierta = (espera = 500) => new Promise((resolver) => {
  if (typeof BroadcastChannel === 'undefined') { resolver(false); return; }
  const canal = new BroadcastChannel(CANAL);
  const terminar = (hay) => { canal.close(); resolver(hay); };
  const reloj = setTimeout(() => terminar(false), espera);
  canal.onmessage = (e) => { if (e.data?.tipo === 'presente') { clearTimeout(reloj); terminar(true); } };
  canal.postMessage({ tipo: 'hay-alguien' });
});

/** Manda una boleta solo si la pantalla está abierta: si no, no queda guardada para aparecer después. */
export const mostrarBoletaEnPantalla = async (factura) => {
  if (!(await hayPantallaAbierta())) return false;
  enviarEstadoPantalla({ modo: 'factura', factura });
  return true;
};

// Al abrir o recargar: una boleta que ya venció no se vuelve a ver ni un instante, y se borra.
const estadoAlAbrir = () => {
  const e = normalizarEstado(leer(CLAVE_ESTADO));
  // Una orden de presentar vale para el momento: al recargar más tarde, sigue la rotación común.
  const vieja = e.modo === 'presentacion' && Date.now() - e.enviadoEn > 10e3;
  if (!vieja && !facturaVencida(e)) return e;
  guardar(CLAVE_ESTADO, ESTADO_INICIAL);
  return ESTADO_INICIAL;
};

/** Guarda los ajustes (diapositivas, precios, voz) y avisa a la pantalla abierta. */
export const guardarAjustesPantalla = (ajustes) => {
  const limpios = normalizarAjustes(ajustes);
  guardar(CLAVE_AJUSTES, limpios);
  if (typeof BroadcastChannel !== 'undefined') {
    const canal = new BroadcastChannel(CANAL);
    canal.postMessage({ tipo: 'ajustes', ajustes: limpios });
    canal.close();
  }
  return limpios;
};

export const ajustesGuardados = () => normalizarAjustes(leer(CLAVE_AJUSTES));

/** Lo que ve y escucha la pantalla: estado + ajustes, siempre al día. */
export const usePantallaNegocio = () => {
  const [estado, setEstado] = useState(estadoAlAbrir);
  const [ajustes, setAjustes] = useState(() => ajustesGuardados());

  useEffect(() => {
    let canal = null;
    const recibir = (m) => {
      if (m?.tipo === 'estado') setEstado(normalizarEstado(m.estado));
      if (m?.tipo === 'hay-alguien') canal?.postMessage({ tipo: 'presente' });
      if (m?.tipo === 'ajustes') setAjustes(normalizarAjustes(m.ajustes));
    };
    if (typeof BroadcastChannel !== 'undefined') {
      canal = new BroadcastChannel(CANAL);
      canal.onmessage = (e) => recibir(e.data);
    }
    // Respaldo: si el navegador no tiene BroadcastChannel, avisa el evento "storage" de las otras ventanas.
    const almacen = (e) => {
      if (e.key === CLAVE_ESTADO) setEstado(normalizarEstado(leer(CLAVE_ESTADO)));
      if (e.key === CLAVE_AJUSTES) setAjustes(ajustesGuardados());
    };
    window.addEventListener('storage', almacen);
    return () => { if (canal) canal.close(); window.removeEventListener('storage', almacen); };
  }, []);

  // Lo que se cambia desde el chat, esté donde esté la persona.
  useEffect(() => onSnapshot(doc(db, 'pantalla_publicidad', 'ajustes'), (s) => {
    const { ajustes: nuevos, hasta } = aplicarRemotos(ajustesGuardados(), s.data(), Number(leer(CLAVE_REMOTOS)) || 0);
    if (!nuevos) return;
    guardar(CLAVE_REMOTOS, hasta);
    setAjustes(guardarAjustesPantalla(nuevos));
  }, () => {}), []);

  // También se borra de la compu: los datos del cliente no quedan guardados después de mostrarse.
  const volverAlCarrusel = useCallback(() => {
    guardar(CLAVE_ESTADO, ESTADO_INICIAL);
    setEstado(ESTADO_INICIAL);
  }, []);
  return { estado, ajustes, volverAlCarrusel };
};
