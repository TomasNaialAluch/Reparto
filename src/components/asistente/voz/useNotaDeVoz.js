import { useCallback, useEffect, useRef, useState } from 'react';
import { crearOido, formatoParaGrabar, MAX_SEGUNDOS, MIN_SEGUNDOS, prepararAudio, volumen } from './grabacion';

// Grabar una nota de audio y pasarla a texto. Es la misma pieza para la página y la app de gerentes: no sabe de Firebase ni
// dibuja nada. Quien la usa le da `interpretar({ audio, mime })`, que devuelve { texto }, y recibe el texto en `alTexto`.
// El audio no se guarda: se tira al cancelar y al terminar. Solo si falla el envío queda en memoria, para no hacerlo repetir.
const hayMicrofono = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder;

const mensajeMicrofono = (e) => {
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return 'Hay que darle permiso al micrófono. Se cambia en los permisos de esta página, en el navegador.';
  if (e?.name === 'NotFoundError') return 'No encuentro ningún micrófono.';
  return 'No pude usar el micrófono. Fijate que no lo esté usando otra app.';
};
const mensajeEnvio = (e) => {
  const code = e?.code || '';
  if (/invalid-argument|resource-exhausted|permission-denied/.test(code)) return e.message;
  if (/unauthenticated/.test(code)) return 'Tu sesión venció. Volvé a entrar.';
  return 'No pude mandar el audio. Fijate la conexión y tocá “Reintentar”.';
};

/**
 * estado: 'nada' | 'pidiendo' (permiso) | 'grabando' | 'lleno' (llegó al máximo) | 'interpretando' | 'fallo' (se puede reintentar)
 */
const useNotaDeVoz = ({ interpretar, alTexto }) => {
  const [estado, setEstado] = useState('nada');
  const [segundos, setSegundos] = useState(0);
  const [nivel, setNivel] = useState(0);
  const [fallo, setFallo] = useState('');
  const nota = useRef(null); // lo que se está grabando ahora
  const listo = useRef(null); // el audio preparado que falta mandar
  const turno = useRef(0); // al cancelar cambia: lo que llegue tarde se ignora
  const fns = useRef({});
  useEffect(() => { fns.current = { interpretar, alTexto }; });

  const soltar = useCallback(() => {
    const n = nota.current;
    nota.current = null;
    if (!n) return;
    clearInterval(n.reloj);
    n.flujo?.getTracks().forEach((t) => { t.onended = null; t.stop(); }); // apaga la luz del micrófono
    n.ctx?.close().catch(() => {});
  }, []);

  const cancelar = useCallback(() => {
    turno.current += 1;
    const n = nota.current;
    if (n?.rec) { n.rec.onstop = null; if (n.rec.state !== 'inactive') n.rec.stop(); }
    soltar();
    listo.current = null;
    setEstado('nada'); setSegundos(0); setNivel(0); setFallo('');
  }, [soltar]);

  const pasarATexto = useCallback(async () => {
    const mio = turno.current;
    setEstado('interpretando'); setFallo('');
    try {
      const r = await fns.current.interpretar(listo.current);
      if (turno.current !== mio) return;
      listo.current = null;
      setEstado('nada'); setSegundos(0);
      fns.current.alTexto(r.texto);
    } catch (e) {
      if (turno.current !== mio) return;
      // Si el servidor no lo aceptó, reintentar gastaría de nuevo para lo mismo.
      const sirve = !/invalid-argument|resource-exhausted|permission-denied/.test(e?.code || '');
      if (!sirve) listo.current = null;
      setFallo(mensajeEnvio(e)); setEstado(sirve ? 'fallo' : 'nada');
    }
  }, []);

  const frenar = (n) => new Promise((ok) => {
    if (n.rec.state === 'inactive') { ok(); return; }
    n.rec.onstop = ok;
    n.rec.stop();
  });

  const empezar = useCallback(async () => {
    if (nota.current) return;
    turno.current += 1;
    const mio = turno.current;
    listo.current = null;
    const n = { trozos: [], oido: crearOido() };
    nota.current = n;
    setFallo(''); setSegundos(0); setNivel(0); setEstado('pidiendo');
    try {
      // El iPhone solo deja medir el volumen si esto se crea en el toque, antes de esperar el permiso.
      const Contexto = window.AudioContext || window.webkitAudioContext;
      if (Contexto) { try { n.ctx = new Contexto(); } catch { /* sin medidor de volumen */ } }
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (turno.current !== mio) { flujo.getTracks().forEach((t) => t.stop()); return; }
      n.flujo = flujo;
      const mimeType = formatoParaGrabar((t) => window.MediaRecorder.isTypeSupported(t));
      n.rec = new window.MediaRecorder(flujo, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32000 });
      n.rec.ondataavailable = (e) => { if (e.data?.size) n.trozos.push(e.data); };
      n.rec.start();
      let analizador; let muestras;
      if (n.ctx) {
        n.ctx.resume?.().catch(() => {});
        analizador = n.ctx.createAnalyser(); analizador.fftSize = 1024;
        muestras = new Float32Array(analizador.fftSize);
        n.ctx.createMediaStreamSource(flujo).connect(analizador);
      }
      const desde = Date.now();
      const alMaximo = async () => { clearInterval(n.reloj); setNivel(0); setEstado('lleno'); await frenar(n); flujo.getTracks().forEach((t) => { t.onended = null; t.stop(); }); };
      n.reloj = setInterval(() => {
        n.segundos = Math.min(MAX_SEGUNDOS, (Date.now() - desde) / 1000);
        setSegundos(n.segundos);
        if (analizador) {
          analizador.getFloatTimeDomainData(muestras);
          const v = volumen(muestras);
          n.oido.oir(v);
          setNivel(Math.min(1, v * 7));
        }
        if (n.segundos >= MAX_SEGUNDOS) alMaximo();
      }, 100);
      // Una llamada o desenchufar los auriculares cortan el micrófono: lo dicho hasta ahí no se pierde.
      flujo.getTracks().forEach((t) => { t.onended = alMaximo; });
      setEstado('grabando');
    } catch (e) {
      if (turno.current !== mio) return;
      soltar();
      setEstado('nada'); setFallo(mensajeMicrofono(e));
    }
  }, [soltar]);

  const mandar = useCallback(async () => {
    if (listo.current) { pasarATexto(); return; }
    const n = nota.current;
    if (!n?.rec || n.cerrando) return;
    n.cerrando = true;
    const mio = turno.current;
    clearInterval(n.reloj);
    setNivel(0); setEstado('interpretando');
    await frenar(n);
    if (turno.current !== mio) return;
    soltar();
    if ((n.segundos || 0) < MIN_SEGUNDOS || !n.oido.hayVoz()) {
      setEstado('nada'); setSegundos(0); setFallo('No se escuchó nada. Probá de nuevo, más cerca del micrófono.');
      return;
    }
    try {
      const mime = n.rec.mimeType || n.trozos[0]?.type || '';
      const audio = await prepararAudio(new Blob(n.trozos, { type: mime }), mime);
      if (turno.current !== mio) return;
      listo.current = audio;
    } catch (e) {
      console.error(e);
      if (turno.current === mio) { setEstado('nada'); setFallo('No pude leer el audio. Grabalo de nuevo.'); }
      return;
    }
    pasarATexto();
  }, [soltar, pasarATexto]);

  // Al salir de la pantalla se apaga el micrófono y se tira lo grabado.
  useEffect(() => () => {
    turno.current += 1;
    const n = nota.current;
    if (n?.rec) { n.rec.onstop = null; if (n.rec.state !== 'inactive') n.rec.stop(); }
    soltar();
  }, [soltar]);

  return { disponible: !!interpretar && hayMicrofono(), estado, ocupado: estado !== 'nada', segundos, nivel, fallo, empezar, cancelar, mandar };
};

export default useNotaDeVoz;
