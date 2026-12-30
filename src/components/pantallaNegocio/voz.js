// La voz de la segunda pantalla, una sola para la publicidad y para las boletas.
//  1. Textos fijos: una grabación (src/assets/pantalla/voz/<id>.mp3).
//  2. Textos que cambian (boletas, clima, noticias): la misma voz, armada en esta compu (vozLocal.worker.js).
//  3. Mientras esa voz se baja, o si la compu no puede: la voz del navegador en español.
// `decir` termina cuando termina de hablar, y devuelve si se llegó a escuchar.
const GRABACIONES = Object.fromEntries(Object.entries(import.meta.glob('../../assets/pantalla/voz/*.mp3', { eager: true, query: '?url', import: 'default' }))
  .map(([ruta, url]) => [ruta.split('/').pop().replace('.mp3', ''), url]));

let cortar = null; // corta lo que se esté diciendo

export const callar = () => { cortar?.(); cortar = null; };

const reproducir = (url, volumen) => new Promise((listo) => {
  const audio = new Audio(url);
  audio.volume = volumen;
  const fin = (ok) => { audio.onended = null; audio.onerror = null; audio.pause(); listo(ok); };
  cortar = () => fin(false);
  audio.onended = () => fin(true);
  audio.onerror = () => fin(false);
  audio.play().catch(() => fin(false));
});

// ── La voz, armada en esta compu ─────────────────────────────────────────
// Armar una frase tarda más que decirla, así que se reparten entre varios procesos y se escuchan en orden.
let obreros = [];
let lista = false;
let audio = null;
let numero = 0;
let pendientes = [];
const armadas = new Map(); // frase → promesa: lo que se repite (noticias, cortes) no se arma de nuevo

/** En frases: se escucha la primera mientras se arma la segunda. */
export const enFrases = (texto) => (texto.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+(?=\S)[^.!?]*)*[.!?]*/g) || []).map((f) => f.trim()).filter(Boolean);

const seguir = () => {
  obreros.filter((o) => o.lista && !o.tarea).forEach((o) => {
    const t = pendientes.shift();
    if (!t) return;
    o.tarea = t;
    o.postMessage({ n: t.n, texto: t.frase });
  });
};
const caido = (o) => {
  o.tarea?.ok(null);
  o.terminate();
  obreros = obreros.filter((x) => x !== o);
  lista = obreros.some((x) => x.lista);
  if (!obreros.length) { pendientes.forEach((t) => t.ok(null)); pendientes = []; }
};
const contratar = () => {
  const o = new Worker(new URL('./vozLocal.worker.js', import.meta.url), { type: 'module' });
  o.onmessage = ({ data }) => {
    if (data.lista === false) { console.warn('Sin la voz propia:', data.error); caido(o); return; }
    if (data.lista) {
      o.lista = true; lista = true;
      // Los demás se suman cuando la voz ya está bajada: la bajada es una sola.
      // Dos y no más: cada uno ocupa bastante memoria.
      if (obreros.length < 2 && navigator.hardwareConcurrency >= 4 && (navigator.deviceMemory || 8) >= 8) contratar();
    } else { const t = o.tarea; o.tarea = null; t?.ok(data.pcm ? data : null); }
    seguir();
  };
  o.onerror = () => caido(o);
  obreros.push(o);
};

/** Se llama desde la pantalla, cuando ya se puede hablar: baja la voz (una sola vez) y la deja lista. */
export const prepararVoz = () => {
  if (obreros.length || typeof Worker === 'undefined' || typeof AudioContext === 'undefined') return;
  contratar();
};

const armar = (frase) => {
  if (!armadas.has(frase)) {
    numero += 1;
    const n = numero;
    const promesa = new Promise((ok) => { pendientes.push({ n, frase, ok }); }).then((d) => { if (!d && armadas.get(frase) === promesa) armadas.delete(frase); return d; });
    armadas.set(frase, promesa);
    if (armadas.size > 80) armadas.delete(armadas.keys().next().value);
    seguir();
  }
  return armadas.get(frase);
};
/** Va armando un texto que se va a decir enseguida. */
export const adelantar = (texto, id = '') => { if (lista && texto && !GRABACIONES[id]) enFrases(texto).forEach(armar); };
const enEstaCompu = (texto, volumen) => new Promise((listo) => {
  audio ||= new AudioContext();
  audio.resume();
  const salida = audio.createGain();
  salida.gain.value = volumen;
  salida.connect(audio.destination);
  let sigue = true;
  const fin = (ok) => { if (!sigue) return; sigue = false; salida.disconnect(); listo(ok); };
  cortar = () => fin(false);
  (async () => {
    let cuando = audio.currentTime + 0.05;
    let sono = false;
    // Lo que quedó de otro texto ya no corre apuro: primero lo que se va a decir ahora.
    pendientes.splice(0).forEach((t) => { armadas.delete(t.frase); t.ok(null); });
    for (const pedida of enFrases(texto).map(armar)) {
      const d = await pedida;
      if (!sigue) return;
      if (!d) { fin(sono); return; }
      const b = audio.createBuffer(1, d.pcm.length, d.hz);
      b.copyToChannel(d.pcm, 0);
      const fuente = audio.createBufferSource();
      fuente.buffer = b;
      fuente.connect(salida);
      cuando = Math.max(cuando, audio.currentTime + 0.05);
      fuente.start(cuando);
      cuando += b.duration + 0.18;
      sono = true;
    }
    setTimeout(() => fin(sono), Math.max(0, cuando - audio.currentTime) * 1000);
  })();
});

const vozEspanol = () => {
  const voces = window.speechSynthesis.getVoices();
  return ['es-AR', 'es-UY', 'es-419', 'es-MX', 'es-US', 'es'].map((l) => voces.find((v) => v.lang.replace('_', '-').startsWith(l))).find(Boolean) || null;
};
const delNavegador = (texto, volumen) => new Promise((listo) => {
  if (!('speechSynthesis' in window)) { listo(false); return; }
  const frase = new SpeechSynthesisUtterance(texto);
  frase.lang = 'es-AR';
  frase.voice = vozEspanol();
  frase.volume = volumen;
  frase.rate = 0.95;
  // Algunos navegadores no avisan que terminaron: a lo sumo se espera esto.
  let reloj = null;
  const fin = (ok) => { clearTimeout(reloj); frase.onend = null; frase.onerror = null; window.speechSynthesis.cancel(); listo(ok); };
  reloj = setTimeout(() => fin(false), 5000 + texto.length * 110);
  cortar = () => fin(false);
  frase.onend = () => fin(true);
  frase.onerror = () => fin(false);
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(frase);
});

/** Dice un texto. Con `id`, usa su grabación si existe. */
export const decir = (texto, { id = '', volumen = 0.8 } = {}) => {
  callar();
  if (!texto || volumen <= 0) return Promise.resolve(false);
  if (GRABACIONES[id]) return reproducir(GRABACIONES[id], volumen);
  return lista ? enEstaCompu(texto, volumen) : delNavegador(texto, volumen);
};
