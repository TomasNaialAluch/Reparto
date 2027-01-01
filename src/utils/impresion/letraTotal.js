// La letra del número de "TOTAL A PAGAR", igual en todas las versiones del comprobante (WhatsApp, mail, link e impresión).
export const LETRA_TOTAL = "font-family:Montserrat,Arial,sans-serif;font-weight:700;letter-spacing:-.02em;font-variant-numeric:lining-nums tabular-nums";
/** Ancho que ocupa cada carácter en promedio, en proporción al tamaño de la letra. */
export const ANCHO_CARACTER = 0.57;
const largo = (texto) => Math.max(String(texto).length, 1);
/** Tamaño de letra para que `texto` entre en `ancho`, sin pasar de `base` (los dos en la misma unidad). */
export const tamanoTotal = (texto, base, ancho) => Math.floor(Math.min(base, ancho / (ANCHO_CARACTER * largo(texto))) * 10) / 10;
/** Lo mismo para la página del link, que cambia de ancho con el celular: 80 px son los márgenes y 480 el ancho máximo. */
export const tamanoTotalCelular = (texto) => `min(clamp(40px,12vw,58px),calc((min(100vw,480px) - 80px) / ${(ANCHO_CARACTER * largo(texto)).toFixed(2)}))`;
