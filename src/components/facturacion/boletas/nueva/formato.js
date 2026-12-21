// Textos chicos que muestra la nueva boleta (fechas, números, iniciales). Sin pantalla: se pueden probar solos.
import { getLocalDateString } from '../../../../utils/date';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const aTexto = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** "2026-12-21" → "21/12/2026" */
export const fechaCorta = (f) => { const [y, m, d] = String(f || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : ''; };

/** 1234.5 → "1.234,5" */
export const miles = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** "Hoy, lunes" / "Ayer, domingo" / "Jueves" según la fecha. */
export const cuandoEs = (fecha, hoy = getLocalDateString()) => {
  const [y, m, d] = String(fecha).split('-').map(Number);
  if (!y) return '';
  const dia = DIAS[new Date(y, m - 1, d).getDay()];
  const [hy, hm, hd] = hoy.split('-').map(Number);
  const ayer = aTexto(new Date(hy, hm - 1, hd - 1));
  if (fecha === hoy) return `Hoy, ${dia}`;
  if (fecha === ayer) return `Ayer, ${dia}`;
  return dia.charAt(0).toUpperCase() + dia.slice(1);
};

/** Cuándo fue la última compra, en palabras. */
export const haceCuanto = (fecha, hoy = getLocalDateString()) => {
  if (!fecha) return 'Sin boletas recientes';
  const [y, m, d] = fecha.split('-').map(Number);
  const [hy, hm, hd] = hoy.split('-').map(Number);
  const dias = Math.round((new Date(hy, hm - 1, hd) - new Date(y, m - 1, d)) / 86400000);
  if (dias <= 0) return 'Última compra: hoy';
  if (dias === 1) return 'Última compra: ayer';
  if (dias < 31) return `Última compra: hace ${dias} días`;
  return `Última compra: ${fechaCorta(fecha)}`;
};

export const iniciales = (nombre) => String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

/** Cuántos productos tienen precio en la ficha del cliente. */
export const preciosEnFicha = (c) => Object.values(c?.precios || {}).filter((p) => Number(p?.precioKg) > 0).length;

/** Condición de IVA para mostrar. */
export const condicionTexto = (condicionIVA) => (condicionIVA === 'CONSUMIDOR FINAL' ? 'Consumidor final' : condicionIVA);
