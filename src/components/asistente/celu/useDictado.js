import { useCallback, useEffect, useRef, useState } from 'react';

// Dictado por voz del celular (reconocimiento de voz del navegador, en español de Argentina).
// Si el navegador no lo trae, `disponible` es false y la pantalla muestra solo el teclado.
// El dictado nunca manda nada solo: `alTerminar(texto)` se llama una vez, con lo que se entendió, cuando la persona deja de hablar.
const Reconocimiento = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

const useDictado = ({ alTerminar }) => {
  const [escuchando, setEscuchando] = useState(false);
  const [parcial, setParcial] = useState('');
  const [fallo, setFallo] = useState('');
  const rec = useRef(null);
  const oido = useRef('');
  const alTerminarRef = useRef(alTerminar);
  alTerminarRef.current = alTerminar;

  const parar = useCallback(() => rec.current?.stop(), []);
  /** Corta y tira lo que se estaba oyendo (por ejemplo, al volver al inicio). */
  const descartar = useCallback(() => {
    const r = rec.current;
    if (!r) return;
    r.onresult = null; r.onend = null; r.onerror = null;
    rec.current = null;
    setEscuchando(false); setParcial('');
    r.abort();
  }, []);

  const empezar = useCallback(() => {
    if (!Reconocimiento || rec.current) return;
    setFallo('');
    setParcial('');
    oido.current = '';
    const r = new Reconocimiento();
    r.lang = 'es-AR';
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let fijo = '';
      let provisorio = '';
      for (let i = 0; i < e.results.length; i += 1) {
        if (e.results[i].isFinal) fijo += e.results[i][0].transcript;
        else provisorio += e.results[i][0].transcript;
      }
      // Algunos celulares nunca dan el texto por definitivo si se corta a mano: se guarda todo lo que se oyó.
      oido.current = `${fijo}${provisorio}`.trim();
      setParcial(oido.current);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setFallo('Hay que darle permiso al micrófono para dictar.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') setFallo('No pude escuchar. Probá de nuevo o escribí.');
    };
    r.onend = () => {
      rec.current = null;
      setEscuchando(false);
      const texto = oido.current;
      setParcial('');
      if (texto) alTerminarRef.current?.(texto);
    };
    rec.current = r;
    setEscuchando(true);
    try {
      r.start();
    } catch {
      rec.current = null;
      setEscuchando(false);
    }
  }, []);

  // Al salir de la pantalla se corta y se descarta lo que se estaba oyendo.
  useEffect(() => () => { alTerminarRef.current = null; rec.current?.abort(); }, []);

  return { disponible: !!Reconocimiento, escuchando, parcial, fallo, empezar, parar, descartar };
};

export default useDictado;
