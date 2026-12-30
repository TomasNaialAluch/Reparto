// Stock real: lo que el operario cuenta en la cámara. No siempre coincide con "lo que entró menos lo que se vendió",
// por eso se anota aparte, con fecha y quién lo contó, y no pisa ningún otro dato.
//
// Cómo se guarda:
//   stock_conteos/{id}  – cada conteo (historial): { corte, corteId|null, kg, fecha, nota, por, nombre, creado: serverTimestamp }
//   stock_real/{corteKey} – el último conteo de cada corte (para ver el stock de un vistazo, sin leer el historial):
//                          { corte, corteId, kg, fecha, por, nombre, actualizado: serverTimestamp }
import { normalizarNombre } from './nombres';
import { parseKg } from './pesadas';

/** Clave estable del corte para el documento del último conteo. */
export const claveCorte = (nombre) => normalizarNombre(nombre).replace(/\s+/g, '-').slice(0, 80);

/** { kg, error }: el peso en kilos (acepta coma) o el motivo por el que no sirve. 0 vale: significa "no queda". */
export const leerKg = (texto) => {
  const t = String(texto ?? '').trim();
  if (!t) return { kg: null, error: 'Poné los kilos.' };
  const kg = parseKg(t);
  if (!Number.isFinite(kg)) return { kg: null, error: 'Los kilos no son un número válido.' };
  if (kg > 50000) return { kg: null, error: 'Son muchos kilos: revisalo.' };
  return { kg: Math.round(kg * 1000) / 1000, error: '' };
};

/** Diferencia con el conteo anterior de ese corte: { dif, texto } (dif null si no había). */
export const diferencia = (anterior, nuevoKg) => {
  if (anterior == null || !Number.isFinite(Number(anterior))) return { dif: null, texto: 'Primer conteo' };
  const dif = Math.round((nuevoKg - Number(anterior)) * 1000) / 1000;
  return { dif, texto: dif === 0 ? 'Igual que antes' : `${dif > 0 ? '+' : ''}${dif.toLocaleString('es-AR')} kg` };
};
