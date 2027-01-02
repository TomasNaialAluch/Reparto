// Cómo se ordenan las opciones del Inicio: bloques (filas de botones), cada uno con un título.
// Cada opción se reconoce por su `path` (o por su `key` si no tiene pantalla propia).
// El diseño es un objeto simple { bloques: [{ clave, titulo, ids }], ocultos: [id] }
// para poder guardarlo tal cual en la base.
export const SECCIONES_HOME = [
  { clave: 'dia', titulo: 'Para hoy', opciones: ['/hoy', '/pedidos', '/bot', '/reparto'] },
  { clave: 'plata', titulo: 'Cuentas y saldos', opciones: ['/saldo-proveedores', '/transferencias', 'gestion-semanal', '/facturacion'] },
  { clave: 'mas', titulo: 'Más', opciones: ['/contactos', '/zonas', '/entregas', '/operario', '/chofer', '/equipo', '/cuentas-clientes', 'herramientas', 'gestion'] },
];

// Opciones que piden haber entrado con la cuenta: llevan un candado dorado arriba a la derecha.
export const CON_CANDADO = ['/facturacion'];

export const ID_HOME_AI = 'home-ai';

export const idDe = (item) => item.key || item.path;

/** El diseño de fábrica: el que se ve mientras nadie lo haya cambiado. */
export const disenoOriginal = () => ({
  bloques: SECCIONES_HOME.map((s, i, todas) => ({
    clave: s.clave,
    titulo: s.titulo,
    ids: i === todas.length - 1 ? [...s.opciones, ID_HOME_AI] : [...s.opciones],
  })),
  ocultos: [],
});

/**
 * Deja el diseño guardado listo para usar con las opciones que existen hoy:
 * saca lo que ya no existe o está repetido, y manda al final del último bloque
 * (o a un bloque nuevo) las opciones que no figuran, para que ninguna se pierda.
 * Sin diseño guardado, usa el original.
 */
export const normalizar = (diseno, items) => {
  const base = diseno && Array.isArray(diseno.bloques) ? diseno : disenoOriginal();
  const existentes = new Set(items.map(idDe));
  const vistos = new Set();
  const limpiar = (ids) => (Array.isArray(ids) ? ids : []).filter((id) => {
    if (!existentes.has(id) || vistos.has(id)) return false;
    vistos.add(id);
    return true;
  });
  const bloques = base.bloques.map((b) => ({ clave: String(b.clave), titulo: String(b.titulo ?? ''), ids: limpiar(b.ids) }));
  const ocultos = limpiar(base.ocultos);
  const sueltas = items.map(idDe).filter((id) => !vistos.has(id));
  if (sueltas.length) {
    if (bloques.length === 0) bloques.push({ clave: 'mas', titulo: 'Más', ids: [] });
    bloques[bloques.length - 1].ids.push(...sueltas);
  }
  return { bloques, ocultos };
};

/** Lo que se ve en el Inicio: bloques con sus opciones, sin las ocultas ni los bloques vacíos. */
export const agruparHome = (items, diseno = null) => {
  const { bloques } = normalizar(diseno, items);
  const porId = new Map(items.map((it) => [idDe(it), it]));
  return bloques
    .map((b) => ({ clave: b.clave, titulo: b.titulo, items: b.ids.map((id) => porId.get(id)) }))
    .filter((g) => g.items.length > 0);
};

// ---- Cambios del editor: cada uno devuelve un diseño nuevo y no toca el que recibe. ----

const sinId = (d, id) => ({
  bloques: d.bloques.map((b) => ({ ...b, ids: b.ids.filter((x) => x !== id) })),
  ocultos: d.ocultos.filter((x) => x !== id),
});

/** Manda una opción al final de un bloque (sirve para mover entre bloques y para mostrar una oculta). */
export const moverAlBloque = (d, id, clave) => {
  if (!d.bloques.some((b) => b.clave === clave)) return d;
  const l = sinId(d, id);
  return { ...l, bloques: l.bloques.map((b) => (b.clave === clave ? { ...b, ids: [...b.ids, id] } : b)) };
};

/** Corre una opción hacia adelante (paso 1) o atrás (paso -1) dentro de su bloque. */
export const moverEnBloque = (d, id, paso) => ({
  ...d,
  bloques: d.bloques.map((b) => {
    const i = b.ids.indexOf(id);
    const j = i + paso;
    if (i < 0 || j < 0 || j >= b.ids.length) return b;
    const ids = [...b.ids];
    [ids[i], ids[j]] = [ids[j], ids[i]];
    return { ...b, ids };
  }),
});

export const ocultar = (d, id) => {
  const l = sinId(d, id);
  return { ...l, ocultos: [...l.ocultos, id] };
};

export const renombrarBloque = (d, clave, titulo) => ({
  ...d,
  bloques: d.bloques.map((b) => (b.clave === clave ? { ...b, titulo } : b)),
});

export const agregarBloque = (d, clave, titulo = 'Nueva fila') => ({
  ...d,
  bloques: [...d.bloques, { clave, titulo, ids: [] }],
});

/** Al borrar un bloque, sus opciones no se pierden: pasan a ocultas. */
export const borrarBloque = (d, clave) => {
  const b = d.bloques.find((x) => x.clave === clave);
  if (!b) return d;
  return { bloques: d.bloques.filter((x) => x.clave !== clave), ocultos: [...d.ocultos, ...b.ids] };
};

export const moverBloque = (d, clave, paso) => {
  const i = d.bloques.findIndex((b) => b.clave === clave);
  const j = i + paso;
  if (i < 0 || j < 0 || j >= d.bloques.length) return d;
  const bloques = [...d.bloques];
  [bloques[i], bloques[j]] = [bloques[j], bloques[i]];
  return { ...d, bloques };
};

/**
 * Pone una opción en un bloque (o en 'ocultos') en el lugar indicado; si no se indica, al final.
 * Es lo que usa el editor al arrastrar.
 */
export const moverTecla = (d, id, destino, indice = Infinity) => {
  const l = sinId(d, id);
  if (destino === 'ocultos') {
    const ocultos = [...l.ocultos];
    ocultos.splice(Math.min(indice, ocultos.length), 0, id);
    return { ...l, ocultos };
  }
  if (!l.bloques.some((b) => b.clave === destino)) return d;
  return {
    ...l,
    bloques: l.bloques.map((b) => {
      if (b.clave !== destino) return b;
      const ids = [...b.ids];
      ids.splice(Math.min(indice, ids.length), 0, id);
      return { ...b, ids };
    }),
  };
};

/** En qué bloque (o 'ocultos') está una opción. */
export const dondeEsta = (d, id) => (d.ocultos.includes(id) ? 'ocultos' : d.bloques.find((b) => b.ids.includes(id))?.clave);
