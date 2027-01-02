// Widgets del Inicio: qué hay y de qué lado va cada uno. Se guardan con el resto del diseño, en `diseno.widgets`.
// Para sumar uno: agregarlo acá y en components/home/widgets/index.jsx.
export const WIDGETS = [
  { id: 'noticias', nombre: 'Noticias', lado: 'izquierda' },
  { id: 'clima', nombre: 'Clima de la semana', lado: 'derecha' },
];
export const LADOS = [
  { clave: 'izquierda', nombre: 'Izquierda' },
  { clave: 'derecha', nombre: 'Derecha' },
  { clave: 'ocultos', nombre: 'No mostrar' },
];

/** Lo guardado, sin repetidos ni widgets que ya no existen. Uno que no figura (es nuevo) va al lado que trae de fábrica. */
export const normalizarWidgets = (guardados) => {
  const faltan = new Map(WIDGETS.map((w) => [w.id, w]));
  const lista = (clave) => (Array.isArray(guardados?.[clave]) ? guardados[clave] : []).filter((id) => faltan.delete(id));
  const w = { izquierda: lista('izquierda'), derecha: lista('derecha'), ocultos: lista('ocultos') };
  faltan.forEach(({ id, lado }) => w[lado].push(id));
  return w;
};

export const ladoDe = (w, id) => LADOS.find(({ clave }) => w[clave].includes(id))?.clave;

/** Pasa un widget al final de un lado. Si ya está ahí, no cambia nada. */
export const ponerWidget = (w, id, lado) => (w[lado].includes(id) ? w : {
  ...Object.fromEntries(LADOS.map(({ clave }) => [clave, w[clave].filter((x) => x !== id)])),
  [lado]: [...w[lado], id],
});

/** Lo sube un lugar dentro de su lado. */
export const subirWidget = (w, id) => {
  const lado = ladoDe(w, id);
  const i = w[lado].indexOf(id);
  if (i < 1) return w;
  const l = [...w[lado]];
  [l[i - 1], l[i]] = [l[i], l[i - 1]];
  return { ...w, [lado]: l };
};
