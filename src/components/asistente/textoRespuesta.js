// Parte la respuesta del asistente en párrafos y grupos de viñetas (cada viñeta se muestra en una cajita).
const VINETA = /^\s*(?:[-•*]|\d+[.)])\s+(.*)$/;

/** Separa el texto en párrafos y grupos de viñetas. */
export const partirRespuesta = (texto) => {
  const bloques = [];
  String(texto || '').split('\n').forEach((linea) => {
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
