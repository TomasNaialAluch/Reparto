// La voz de la segunda pantalla, una sola para la publicidad y para las boletas.
//  1. Textos fijos: una grabación (src/assets/pantalla/voz/<id>.mp3).
//  2. Textos que cambian (boletas, clima, noticias): la voz del navegador en español.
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
  return GRABACIONES[id] ? reproducir(GRABACIONES[id], volumen) : delNavegador(texto, volumen);
};
