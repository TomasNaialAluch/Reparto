// Comunicación entre la ventana de control y la pantalla del cliente.
// Van por BroadcastChannel (ventanas del mismo navegador, sin servidor). Lo último enviado se guarda en el
// navegador de la compu para que la pantalla, si se abre o se recarga, arranque con lo que corresponde.
// Más adelante el programa de la compu puede mandar estos mismos mensajes: el formato no cambia.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CANAL, CLAVE_ESTADO, CLAVE_AJUSTES, ESTADO_INICIAL,
  normalizarAjustes, normalizarEstado,
} from '../utils/pantallaNegocio';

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
  const [estado, setEstado] = useState(() => normalizarEstado(leer(CLAVE_ESTADO)));
  const [ajustes, setAjustes] = useState(() => ajustesGuardados());
  const ultimoRef = useRef(estado.enviadoEn);

  useEffect(() => {
    const recibir = (m) => {
      if (m?.tipo === 'estado') { ultimoRef.current = m.estado.enviadoEn; setEstado(normalizarEstado(m.estado)); }
      if (m?.tipo === 'ajustes') setAjustes(normalizarAjustes(m.ajustes));
    };
    let canal = null;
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

  const volverAlCarrusel = useCallback(() => setEstado((e) => ({ ...ESTADO_INICIAL, enviadoEn: e.enviadoEn })), []);
  return { estado, ajustes, volverAlCarrusel };
};
