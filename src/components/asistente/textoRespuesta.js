// Parte la respuesta del asistente en párrafos y grupos de viñetas (cada viñeta se muestra en una cajita).
const VINETA = /^\s*(?:[-•*]|\d+[.)])\s+(.*)$/;

/** Los ** que quedaron sin pareja no se muestran, y "**Cliente:** Ana" se lee como "Cliente: Ana". */
const limpiarMarcas = (texto) => String(texto || '')
  .replace(/\*\*([^*\n]+?):\s*\*\*\s*/g, '$1: ')
  .split('\n').map((l) => ((l.match(/\*\*/g) || []).length % 2 ? l.replace(/\*\*/g, '') : l)).join('\n');

/** Separa el texto en párrafos y grupos de viñetas. */
export const partirRespuesta = (texto) => {
  const bloques = [];
  limpiarMarcas(texto).split('\n').forEach((linea) => {
    if (!linea.trim()) return;
    const m = VINETA.exec(linea);
    const ultimo = bloques[bloques.length - 1];
    if (m) {
      if (ultimo?.tipo === 'lista') ultimo.items.push(m[1].trim());
      else bloques.push({ tipo: 'lista', items: [m[1].trim()] });
    } else bloques.push({ tipo: 'parrafo', texto: linea.trim() });
  });
  return bloques;
};

const ESTADOS = { ejecutada: 'ya confirmada y guardada', cancelada: 'cancelada o reemplazada por otra', error: 'no se pudo guardar', dudosa: 'no se sabe si se guardó' };
const renglon = (r) => (typeof r === 'string' ? r : [r.producto, r.kg && `${r.kg} kg`, r.precioKg > 0 && `a $ ${r.precioKg}`].filter(Boolean).join(' '));

/** El texto de un mensaje más qué mostraba su tarjeta: como la respuesta ya no la repite, el asistente tiene que saberlo para corregirla. */
export const textoParaHistorial = ({ texto, acciones = [] }) => [
  texto,
  ...acciones.filter((a) => a.tipo === 'vista').map((a) => `[Tarjeta: pedidos del ${a.fecha} a la vista, para tocar${a.abiertoDe ? `; tiene abierto el de ${a.abiertoDe}` : ''}]`),
  ...acciones.filter((a) => a.tipo === 'mostrar').map((a) => `[Tarjeta para ver o imprimir: ${String(a.resumen).replace(/[[\]]/g, '')}]`),
  ...acciones.filter((a) => a.tipo === 'app').map((a) => {
    const detalle = a.kind === 'boleta_nueva' ? (a.datos?.renglones || []).map(renglon)
      : a.kind === 'pedidos_varios' ? (a.datos?.pedidos || []).map((p) => `${p.cliente}: ${p.renglones.join(', ')}`) : [];
    const partes = [a.resumen, ...detalle, ESTADOS[a.estado] || 'sin confirmar'];
    return `[Tarjeta: ${partes.join('; ').replace(/[[\]]/g, '')}]`;
  }),
].join('\n');
