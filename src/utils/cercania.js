// "Estás llegando" y "¿ya le entregaste?": qué avisarle al chofer según dónde está. Lógica pura.
import { distanciaM } from './ubicacionChofer';

export const METROS_LLEGANDO = 250; // al próximo del recorrido se le avisa a esta distancia
export const METROS_PUERTA = 80; // a los demás, recién en la puerta: puede estar pasando de largo
export const METROS_SE_FUE = 400; // más lejos que esto, siguió viaje (mayor que lo otro, para que no titile)
export const MS_PARADA = 2 * 60_000; // si estuvo menos que esto, pasó de largo: no se le pregunta nada
const PRECISION_MINIMA = 120; // un punto con más error que esto no sirve para decidir

/**
 * `estado`: { [id]: { desde: ms } } de los que tiene cerca; lo que devolvió la vez anterior.
 * `paradas`: las que faltan entregar, en el orden del recorrido (la primera es la próxima).
 * Devuelve { estado, llegando: [a las que recién se acercó], seFue: [donde paró y se alejó sin anotar la entrega] }.
 */
export const revisarCercania = (estado, paradas, { lat, lng, precision = 0 }, ahora = Date.now()) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || precision > PRECISION_MINIMA) return { estado, llegando: [], seFue: [] };
  const r = { estado: {}, llegando: [], seFue: [] };
  const proxima = paradas.find((p) => !estado[p.id])?.id;
  paradas.forEach((p) => {
    const antes = estado[p.id];
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
    const d = distanciaM({ lat, lng }, p);
    if (antes) {
      if (d <= METROS_SE_FUE) r.estado[p.id] = antes;
      else if (ahora - antes.desde >= MS_PARADA) r.seFue.push(p);
    } else if (d <= (p.id === proxima ? METROS_LLEGANDO : METROS_PUERTA)) {
      r.estado[p.id] = { desde: ahora };
      r.llegando.push(p);
    }
  });
  return r;
};
