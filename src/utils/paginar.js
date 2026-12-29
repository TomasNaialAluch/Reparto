// Buscar y paginar listas que pueden crecer mucho. No toca Firebase: se prueba solo.

/** Minúsculas y sin tildes, para que "jose" encuentre "José". */
export const sinTildes = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** ¿El texto tiene todas las palabras de la búsqueda (en cualquier orden)? */
export const coincide = (texto, busqueda) => {
  const palabras = sinTildes(busqueda).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const base = sinTildes(texto);
  return palabras.every((p) => base.includes(p));
};

/** Los que coinciden con la búsqueda. `textoDe(item)` dice en qué texto buscar. */
export const filtrarPorTexto = (items, busqueda, textoDe) =>
  (String(busqueda || '').trim() ? items.filter((it) => coincide(textoDe(it), busqueda)) : items);

/** Una página de la lista. Si la página pedida ya no existe (porque la lista se achicó), devuelve la última. */
export const paginar = (items, pagina, porPagina) => {
  const total = items.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const actual = Math.min(Math.max(1, pagina || 1), paginas);
  const desde = (actual - 1) * porPagina;
  return { items: items.slice(desde, desde + porPagina), pagina: actual, paginas, total, desde: total ? desde + 1 : 0, hasta: Math.min(total, desde + porPagina) };
};
