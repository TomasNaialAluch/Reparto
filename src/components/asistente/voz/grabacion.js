// Lo que hace falta para mandar un audio, sin pantalla ni React. Cada aparato graba distinto: Android y las computadoras en
// webm u ogg, que la IA lee tal cual; el iPhone en mp4, que se pasa a WAV acá mismo antes de mandarlo.
export const MAX_SEGUNDOS = 120; // el mismo tope que functions/src/interpretarAudio.js
export const MIN_SEGUNDOS = 0.6; // menos que esto es un toque sin querer
const HERTZ = 16000; // lo que usa la IA para escuchar: más no mejora y pesa el doble

/** Con qué grabar. La IA lee webm y ogg directo; '' deja que el aparato elija. */
export const formatoParaGrabar = (soporta) => ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => soporta(t)) || '';
export const seMandaDirecto = (mime) => /^audio\/(webm|ogg)\b/i.test(String(mime || ''));

/** "0:07", "1:30" */
export const reloj = (segundos) => { const s = Math.max(0, Math.floor(segundos)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Qué tan fuerte suena un pedacito, de 0 a 1. */
export const volumen = (muestras) => Math.sqrt(muestras.reduce((s, x) => s + x * x, 0) / (muestras.length || 1));

/**
 * Oído para no mandar silencio. Se le da el volumen varias veces por segundo. `hayVoz` es false solo si de verdad midió y
 * nunca sonó nada: si el aparato no deja medir (todo en cero exacto), no frena el audio.
 */
export const crearOido = ({ minimo = 0.012, veces = 3 } = {}) => {
  let medidas = 0; let fuertes = 0;
  return {
    oir: (v) => { if (v > 0) medidas += 1; if (v >= minimo) fuertes += 1; },
    hayVoz: () => medidas < 5 || fuertes >= veces,
  };
};

/** Muestras (-1 a 1, un canal, 16 kHz) → archivo WAV. */
export const aWav = (muestras) => {
  const v = new DataView(new ArrayBuffer(44 + muestras.length * 2));
  const texto = (pos, t) => [...t].forEach((c, i) => v.setUint8(pos + i, c.charCodeAt(0)));
  texto(0, 'RIFF'); v.setUint32(4, 36 + muestras.length * 2, true); texto(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, HERTZ, true); v.setUint32(28, HERTZ * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  texto(36, 'data'); v.setUint32(40, muestras.length * 2, true);
  muestras.forEach((x, i) => { const y = Math.max(-1, Math.min(1, x)); v.setInt16(44 + i * 2, y < 0 ? y * 0x8000 : y * 0x7fff, true); });
  return new Uint8Array(v.buffer);
};

export const aBase64 = (bytes) => {
  let t = '';
  for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(t);
};

/** Lo grabado → { audio: base64, mime }, listo para mandar. */
export const prepararAudio = async (blob, mime) => {
  const bytes = await blob.arrayBuffer();
  if (seMandaDirecto(mime)) return { audio: aBase64(new Uint8Array(bytes)), mime: mime.split(';')[0].toLowerCase() };
  const Contexto = window.AudioContext || window.webkitAudioContext;
  const ctx = new Contexto();
  try {
    const leido = await ctx.decodeAudioData(bytes);
    const largo = Math.min(Math.ceil(leido.duration * HERTZ), HERTZ * MAX_SEGUNDOS);
    const Fuera = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const off = new Fuera(1, largo, HERTZ);
    const fuente = off.createBufferSource();
    fuente.buffer = leido; fuente.connect(off.destination); fuente.start();
    return { audio: aBase64(aWav((await off.startRendering()).getChannelData(0))), mime: 'audio/wav' };
  } finally { ctx.close().catch(() => {}); }
};
