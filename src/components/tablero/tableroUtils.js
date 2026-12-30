// Utilidades del Home en formato "tablero": grilla, posiciones por defecto y detección de grupos.

export const COLS = 14;
export const ROWS = 9;

// Colores NEWLOOK (ver README-NEWLOOK.md y las variables de src/index.css).
export const COLOR_FONDO = '#F5F7F9';
export const COLOR_PISO = '#E7ECF0';
export const COLOR_FICHA = '#FFFFFF';
export const COLOR_FICHA_HOVER = '#EEF6F4';
export const COLOR_ACENTO = '#6A8899';
export const COLOR_BORDE = '#B8C6D0';
export const COLOR_TEXTO = '#3a5060';

// Identificadores que se guardan en cada grupo. No se cambian para no tocar lo ya guardado:
// lo que se ve en pantalla sale de colorDeGrupo().
export const COLORES_GRUPO = ['#8cf0d4', '#ffd166', '#ff8fa3', '#b79cff', '#7dd3fc', '#fdba74'];
const TONOS_GRUPO = ['#BEE3DB', '#FFE7AD', '#C5D3DD', '#A3D2CA', '#D3E4EE', '#DDE2E6'];
export const colorDeGrupo = (guardado) => TONOS_GRUPO[Math.max(0, COLORES_GRUPO.indexOf(guardado))];

export const GRUPO_MIN = 3; // "más de 2" fichas

export const claveCelda = (c, r) => `${c},${r}`;

export const celdaAMundo = (c, r) => [c - (COLS - 1) / 2, r - (ROWS - 1) / 2];

export const mundoACelda = (x, z) => [
  Math.min(COLS - 1, Math.max(0, Math.round(x + (COLS - 1) / 2))),
  Math.min(ROWS - 1, Math.max(0, Math.round(z + (ROWS - 1) / 2))),
];

export const claveItem = (item, i) => item.path || item.key || `item-${i}`;

// 4 columnas x 3 filas, con separación para que no arranquen "agrupadas"
export function posicionesPorDefecto(keys) {
  const out = {};
  keys.forEach((k, i) => {
    out[k] = { c: 2 + (i % 4) * 3, r: 1 + Math.floor(i / 4) * 3 };
  });
  return out;
}

// Celda libre más cercana a (c, r), ignorando la ficha `ignorar`
export function celdaLibreCercana(c, r, positions, ignorar) {
  const ocupadas = new Set(
    Object.entries(positions)
      .filter(([k]) => k !== ignorar)
      .map(([, p]) => claveCelda(p.c, p.r))
  );
  if (!ocupadas.has(claveCelda(c, r))) return { c, r };
  let mejor = null;
  let mejorD = Infinity;
  for (let cc = 0; cc < COLS; cc++) {
    for (let rr = 0; rr < ROWS; rr++) {
      if (ocupadas.has(claveCelda(cc, rr))) continue;
      const d = (cc - c) ** 2 + (rr - r) ** 2;
      if (d < mejorD) {
        mejorD = d;
        mejor = { c: cc, r: rr };
      }
    }
  }
  return mejor || { c, r };
}

// Grupos = componentes conexos (vecinos en cruz) de fichas con tamaño >= GRUPO_MIN
export function calcularClusters(positions) {
  const porCelda = new Map();
  Object.entries(positions).forEach(([k, p]) => porCelda.set(claveCelda(p.c, p.r), k));
  const visto = new Set();
  const clusters = [];
  for (const [k, p] of Object.entries(positions)) {
    if (visto.has(k)) continue;
    const comp = [];
    const cola = [k];
    visto.add(k);
    while (cola.length) {
      const cur = cola.pop();
      comp.push(cur);
      const { c, r } = positions[cur];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
        const vecino = porCelda.get(claveCelda(c + dc, r + dr));
        if (vecino && !visto.has(vecino)) {
          visto.add(vecino);
          cola.push(vecino);
        }
      });
    }
    if (comp.length >= GRUPO_MIN) clusters.push(comp);
    void p;
  }
  return clusters;
}

// Mantiene título y color de un grupo aunque cambien sus miembros (se empareja por mayor solapamiento)
export function reconciliarGrupos(positions, guardados = []) {
  const clusters = calcularClusters(positions);
  const usados = new Set();
  const colorUsado = new Set();
  const resultado = clusters.map((miembros) => {
    let mejor = null;
    let mejorSolape = 0;
    guardados.forEach((g) => {
      if (usados.has(g.id)) return;
      const s = g.miembros.filter((m) => miembros.includes(m)).length;
      if (s > mejorSolape) {
        mejorSolape = s;
        mejor = g;
      }
    });
    if (mejor) {
      usados.add(mejor.id);
      colorUsado.add(mejor.color);
      return { id: mejor.id, titulo: mejor.titulo || '', color: mejor.color, miembros };
    }
    return { id: null, titulo: '', color: null, miembros };
  });
  return resultado.map((g) => {
    if (g.id) return g;
    const color = COLORES_GRUPO.find((c) => !colorUsado.has(c)) || COLORES_GRUPO[0];
    colorUsado.add(color);
    return { ...g, id: `g-${Math.random().toString(36).slice(2, 9)}`, color };
  });
}
