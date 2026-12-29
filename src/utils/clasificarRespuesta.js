// ¿Una respuesta de cliente parece un pedido o es charla ("hola", "gracias")? No toca Firebase.
// Es solo una ayuda para ordenar: nunca descarta ni pasa nada sola, lo decide una persona.
import { parsearRenglones } from './whatsapp.js';
import { sinTildes } from './paginar.js';

const SOLO_CHARLA = /^(hola+|buen[oa]s?( ?(dias|tardes|noches))?|que tal|gracias|muchas gracias|mil gracias|ok+|oka|dale|listo|perfecto|genial|si|no|jaj[ja]*|todo bien|como va|como andas|como estas|chau|hasta luego|\?+)$/;

/** 'pedido' si parece que pide algo; 'charla' si es un saludo o algo demasiado corto para ser un pedido. */
export const clasificarRespuesta = (texto) => {
  const limpio = sinTildes(texto).replace(/[!¡¿.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!limpio) return 'charla';
  if (SOLO_CHARLA.test(limpio)) return 'charla';
  const palabras = limpio.split(' ').length;
  const conNumero = /\d/.test(limpio);
  const variosRenglones = parsearRenglones(texto).length > 1;
  if (conNumero || variosRenglones) return 'pedido';
  return palabras >= 3 ? 'pedido' : 'charla';
};
