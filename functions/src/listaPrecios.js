// La lista de precios separada en cortes, fiambres, embutidos y achuras, para leerla fácil.
export const GRUPOS = ['Cortes', 'Fiambres', 'Embutidos', 'Achuras'];

const ACHURAS = /achura|menudenc|chinchulin|corazon|higado|lengua|molleja|mondongo|rinon|tripa|seso|\bochi\b/;
const EMBUTIDOS = /embutid|chacinad|chori|salchicha|morcilla|candelario|colorado|parrillera|longaniza|salame/;
// La ahumada es un corte elaborado, no un embutido: va como fiambre.
const FIAMBRES = /ahumad|fiambre/;

const sinTildes = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** La categoría cargada en Mercadería manda; si no dice nada, se decide por el nombre. */
export const grupoDe = (nombre, categoria = '') => {
  // El nombre gana acá: un "chorizo ahumado" sigue siendo embutido, pero la ahumada sola es fiambre.
  const n = sinTildes(nombre);
  if (FIAMBRES.test(n) && !EMBUTIDOS.test(n)) return 'Fiambres';
  for (const texto of [sinTildes(categoria), sinTildes(nombre)]) {
    if (ACHURAS.test(texto)) return 'Achuras';
    if (EMBUTIDOS.test(texto)) return 'Embutidos';
    if (FIAMBRES.test(texto)) return 'Fiambres';
  }
  return 'Cortes';
};

/** [{ corte, precio, grupo }] de lo disponible y con precio, ordenado por grupo y nombre. */
export const listaDePrecios = (precios = [], cortes = []) => {
  const categorias = new Map(cortes.map((c) => [c.id, c.categoria]));
  return precios
    .filter((p) => p?.disponible !== false && Number(p?.precioKg) > 0 && p?.corte)
    .map((p) => ({ corte: String(p.corte), precio: Number(p.precioKg), grupo: grupoDe(p.corte, categorias.get(p.id)) }))
    .sort((a, b) => GRUPOS.indexOf(a.grupo) - GRUPOS.indexOf(b.grupo) || a.corte.localeCompare(b.corte, 'es'));
};

const fechaCorta = (f) => {
  const [, m, d] = String(f || '').split('-');
  return m && d ? `${Number(d)}/${Number(m)}` : '';
};

/** El mismo listado en texto, con un título por grupo (así se manda por WhatsApp). */
export const textoPorGrupos = (lista, actualizado = '') => [
  actualizado ? `Precios por kg (actualizados el ${fechaCorta(actualizado)}):` : 'Precios por kg:',
  ...GRUPOS.map((g) => {
    const filas = lista.filter((p) => p.grupo === g);
    return filas.length
      ? `\n*${g.toUpperCase()}*\n${filas.map((p) => `• ${p.corte}: $${p.precio.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`).join('\n')}`
      : '';
  }).filter(Boolean),
].join('\n');
