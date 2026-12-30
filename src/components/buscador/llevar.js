// Lleva a la persona hasta el lugar justo de una pantalla: toca las marcas `data-ir` en orden (la solapa y después el botón que
// abre el formulario). Si la última no es un botón, la muestra y pone el cursor en su primer casillero.
// Nunca guarda nada: las marcas están solo en solapas, buscadores, formularios y botones que abren.
const ESPERA = 10000; // las pantallas pueden tardar en traer sus datos
const CADA = 80;
const ASIENTA = 400; // si se toca una solapa mientras la pantalla todavía entra animada, el contenido puede quedar en blanco
let vuelta = 0;

const yaEsta = (el) => ['aria-selected', 'aria-expanded', 'aria-pressed'].some((a) => el.getAttribute(a) === 'true') || el.getAttribute('aria-current') === 'page';
const seVe = (el) => el.getClientRects().length > 0;

const esperar = (clave, sigue) => new Promise((listo) => {
  const desde = Date.now();
  const hasta = desde + ESPERA;
  const mirar = () => {
    if (!sigue()) { listo(null); return; }
    const todas = [...document.querySelectorAll(`[data-ir="${clave}"]`)];
    const el = todas.find(seVe) || todas[0];
    if (el && (!el.disabled || Date.now() > hasta)) {
      // Si apareció recién, se la deja terminar de entrar.
      if (Date.now() - desde < CADA) listo(el);
      else setTimeout(() => listo(sigue() ? (el.isConnected ? el : document.querySelector(`[data-ir="${clave}"]`)) : null), ASIENTA);
      return;
    }
    if (Date.now() > hasta) { listo(null); return; }
    setTimeout(mirar, CADA);
  };
  mirar();
});

const mostrar = (el) => {
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: el.offsetHeight > window.innerHeight * 0.7 ? 'start' : 'center' });
  el.classList.add('ir-marcado');
  setTimeout(() => el.classList.remove('ir-marcado'), 2600);
  el.querySelector('input:not([type="checkbox"]):not([type="hidden"]):not([disabled]), textarea, select')?.focus({ preventScroll: true });
};

/** Devuelve true si llegó hasta la última marca. */
export const llevar = async (marcas = []) => {
  vuelta += 1;
  const esta = vuelta;
  // Si la persona toca algo mientras tanto, manda ella.
  const soltar = (e) => { if (e.isTrusted) vuelta += 1; };
  window.addEventListener('pointerdown', soltar, { once: true });
  try {
    for (let i = 0; i < marcas.length; i += 1) {
      const el = await esperar(marcas[i], () => vuelta === esta);
      if (!el) return false;
      const seToca = ['BUTTON', 'A'].includes(el.tagName) && !el.disabled && !el.hasAttribute('data-ir-solo-mostrar');
      if (!seToca) mostrar(el);
      else if (!yaEsta(el)) el.click();
    }
    return true;
  } finally {
    window.removeEventListener('pointerdown', soltar);
  }
};
