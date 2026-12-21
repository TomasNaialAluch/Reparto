import { normalizarNombre } from '../../../../utils/nombres';

/** Resalta lo que se escribió dentro de un nombre (sin importar tildes ni mayúsculas). */
export default function Marcado({ texto, q }) {
  const k = normalizarNombre(q);
  const i = k ? normalizarNombre(texto).indexOf(k) : -1;
  if (i < 0) return texto;
  return <>{texto.slice(0, i)}<mark>{texto.slice(i, i + k.length)}</mark>{texto.slice(i + k.length)}</>;
}
