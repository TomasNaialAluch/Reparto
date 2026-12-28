// Buscador de clientes para la boleta de venta: sirve igual con 30 que con 3.000 fichas.
// Busca por nombre (sin tildes, también alias), por CUIT/DNI o por teléfono, y muestra pocos resultados.
import { normalizarNombre } from './nombres';
import { soloDigitos } from './datosFiscales';

const telefonosDe = (c) => [c?.contacto?.telefono, ...(c?.contacto?.telefonosExtra || []), c?.telefono]
  .map(soloDigitos).filter(Boolean);

/**
 * Actividad por cliente a partir de las boletas: { [clienteId]: { ultima: 'aaaa-mm-dd', cantidad } }.
 */
export const actividadDeClientes = (boletas = []) => {
  const out = {};
  boletas.forEach((b) => {
    if (!b?.clienteId) return;
    const a = out[b.clienteId] || { ultima: '', cantidad: 0 };
    const f = String(b.fecha || '').slice(0, 10);
    out[b.clienteId] = { ultima: f > a.ultima ? f : a.ultima, cantidad: a.cantidad + 1 };
  });
  return out;
};

/**
 * Clientes que coinciden con lo escrito, los mejores primero (máximo `limite`).
 * Sin texto: los que más compran (y después los que compraron hace menos).
 */
export const buscarClientes = (clientes = [], texto = '', actividad = {}, limite = 8) => {
  const q = normalizarNombre(texto);
  const digitos = soloDigitos(texto);
  const act = (c) => actividad[c.id] || { ultima: '', cantidad: 0 };
  const porUso = (a, b) => act(b).cantidad - act(a).cantidad
    || act(b).ultima.localeCompare(act(a).ultima)
    || String(a.nombre).localeCompare(String(b.nombre), 'es');

  if (!q) return [...clientes].filter((c) => act(c).cantidad > 0).sort(porUso).slice(0, limite);

  const puntaje = (c) => {
    const nombres = [c.nombre, ...(c.alias || [])].map(normalizarNombre);
    if (nombres.some((n) => n.startsWith(q))) return 3;
    if (nombres.some((n) => n.split(' ').some((p) => p.startsWith(q)))) return 2;
    if (nombres.some((n) => n.includes(q))) return 1;
    // Solo números: CUIT/DNI o teléfono (con 3 números o más para no traer cualquier cosa)
    if (digitos.length >= 3 && digitos.length === String(texto).replace(/[\s\-.()+]/g, '').length) {
      if (soloDigitos(c?.fiscal?.nroDoc).includes(digitos)) return 1;
      if (telefonosDe(c).some((t) => t.includes(digitos))) return 1;
    }
    if ((c.etiquetas || []).map(normalizarNombre).some((t) => t.startsWith(q) || t.includes(q))) return 2;
    return 0;
  };
  return clientes
    .map((c) => ({ c, p: puntaje(c) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || porUso(a.c, b.c))
    .slice(0, limite)
    .map((x) => x.c);
};

/** Cuántos clientes coinciden en total (para "4 de 3.000"). */
export const contarCoincidencias = (clientes = [], texto = '') => (texto.trim()
  ? buscarClientes(clientes, texto, {}, Infinity).length : clientes.length);

/** Productos que coinciden con lo escrito (por descripción o código), en orden alfabético. */
export const buscarProductos = (productos = [], texto = '', limite = 8) => {
  const q = normalizarNombre(texto);
  const lista = !q ? productos : productos.filter((p) => normalizarNombre(p.descripcion).includes(q)
    || normalizarNombre(p.codigo).startsWith(q));
  return [...lista]
    .sort((a, b) => Number(normalizarNombre(b.descripcion).startsWith(q)) - Number(normalizarNombre(a.descripcion).startsWith(q))
      || String(a.descripcion).localeCompare(String(b.descripcion), 'es'))
    .slice(0, limite);
};
