// El sonido de los avisos. Los navegadores no dejan sonar nada hasta que alguien toca la página,
// así que el audio se "destraba" con el primer toque y queda listo.
const CLAVE_SILENCIO = 'avisos_sin_sonido';
let ctx = null;
let quedoPendiente = false; // algo quiso sonar antes del primer toque
const oyentes = new Set();
const avisar = () => oyentes.forEach((f) => f());

const silenciado = () => {
  try { return localStorage.getItem(CLAVE_SILENCIO) === '1'; } catch { return false; }
};

/** 'activo' | 'bloqueado' (falta un toque) | 'silenciado' */
export const estadoSonido = () => {
  if (silenciado()) return 'silenciado';
  return ctx?.state === 'running' ? 'activo' : 'bloqueado';
};

export const escucharSonido = (f) => {
  oyentes.add(f);
  return () => oyentes.delete(f);
};

/** Tres notas que suben, dos veces: distinto de la campana de la agenda. */
export const sonar = () => {
  if (estadoSonido() !== 'activo') {
    quedoPendiente = estadoSonido() === 'bloqueado';
    return;
  }
  [0, 0.6].forEach((vuelta) => [660, 880, 1320].forEach((hz, i) => {
    const desde = ctx.currentTime + vuelta + i * 0.13;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, desde);
    gain.gain.exponentialRampToValueAtTime(0.4, desde + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, desde + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(desde);
    osc.stop(desde + 0.2);
  }));
};

/** Llamar desde un toque o una tecla. */
export const destrabar = async () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!ctx) {
      ctx = new Ctx();
      ctx.onstatechange = avisar;
    }
    if (ctx.state !== 'running') await ctx.resume();
  } catch { /* sin audio en este navegador */ }
  avisar();
  if (quedoPendiente && estadoSonido() === 'activo') {
    quedoPendiente = false;
    sonar();
  }
};

export const silenciar = async (si) => {
  try { localStorage.setItem(CLAVE_SILENCIO, si ? '1' : '0'); } catch { /* sin almacenamiento */ }
  if (!si) {
    await destrabar();
    sonar();
  }
  avisar();
};
