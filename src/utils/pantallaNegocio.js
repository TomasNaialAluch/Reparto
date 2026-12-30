// Segunda pantalla del negocio (la que mira el cliente). Lógica pura: qué se muestra y qué se dice en voz alta.
// La pantalla y el panel de control hablan por un canal del navegador (ver hooks/usePantallaNegocio.js).
// Nada de acá sale de la compu: no toca la base ni manda datos a ningún servidor.

import { DATOS_LA_TRINIDAD } from '../config/datosLaTrinidad';
import { pesos } from './comprobanteNoFiscal';

export const CANAL = 'pantalla-negocio';
export const CLAVE_ESTADO = 'pantalla-negocio:estado';
export const CLAVE_AJUSTES = 'pantalla-negocio:ajustes';

/** Cuánto dura una factura en pantalla antes de volver a las animaciones, si nadie la saca (segundos). */
export const SEGUNDOS_FACTURA = 45;

export const DIAPOSITIVAS = [
  { id: 'bienvenida', titulo: 'Bienvenida y horario' },
  { id: 'precios', titulo: 'Precios del día' },
  { id: 'trabajamos', titulo: 'Cómo trabajamos' },
  { id: 'bot', titulo: 'Cómo usar el bot' },
];

export const AJUSTES_INICIALES = {
  // Qué diapositivas giran y cuántos segundos dura cada una.
  activas: ['bienvenida', 'trabajamos', 'bot'],
  segundos: 12,
  voz: true,
  // Precios que se muestran. Los carga una persona: acá no hay ninguno de ejemplo para no mostrar un número falso.
  precios: [], // [{ id, nombre, precio }]
};

/** Estado de lo que se ve ahora. `modo`: 'carrusel' (animaciones), 'factura' o 'apagada'. */
export const ESTADO_INICIAL = { modo: 'carrusel', factura: null, enviadoEn: 0 };

/** Deja un número de precio válido o null. Acepta coma decimal ("1.250,50"). */
export const leerPrecio = (texto) => {
  if (typeof texto === 'number') return Number.isFinite(texto) && texto >= 0 ? texto : null;
  const t = String(texto ?? '').trim().replace(/\$/g, '').replace(/\s/g, '');
  if (!t) return null;
  const milesConPunto = /^\d{1,3}(\.\d{3})+$/.test(t); // "9.000" son nueve mil
  const normal = t.includes(',') || milesConPunto ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(normal);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Limpia ajustes guardados (pueden venir viejos, rotos o a medio escribir). */
export const normalizarAjustes = (guardados) => {
  const g = guardados && typeof guardados === 'object' ? guardados : {};
  const ids = DIAPOSITIVAS.map((d) => d.id);
  const activas = Array.isArray(g.activas) ? g.activas.filter((id) => ids.includes(id)) : AJUSTES_INICIALES.activas;
  const segundos = Number(g.segundos);
  const precios = (Array.isArray(g.precios) ? g.precios : [])
    .map((p, i) => ({ id: String(p?.id || `p${i}`), nombre: String(p?.nombre || '').trim(), precio: leerPrecio(p?.precio) }))
    .filter((p) => p.nombre && p.precio !== null);
  return {
    activas: ids.filter((id) => activas.includes(id)),
    segundos: Number.isFinite(segundos) ? Math.min(60, Math.max(5, Math.round(segundos))) : AJUSTES_INICIALES.segundos,
    voz: g.voz !== false,
    precios,
  };
};

/** Diapositivas que giran: las activas, y "precios" solo si hay precios cargados. */
export const diapositivasQueGiran = (ajustes) => {
  const a = normalizarAjustes(ajustes);
  return a.activas.filter((id) => id !== 'precios' || a.precios.length > 0);
};

/** Lo mínimo de una boleta para mostrarla al cliente (sin costos ni saldos). `datos` sale de datosComprobante(). */
export const facturaParaPantalla = (datos) => ({
  cliente: String(datos?.cliente || ''),
  numero: String(datos?.numero || ''),
  fecha: String(datos?.fecha || ''),
  total: Number(datos?.total) || 0,
  anulada: Boolean(datos?.anulada),
  filas: (datos?.filas || []).map((f) => ({
    producto: String(f.producto || ''),
    kg: f.kg === null || f.kg === undefined ? null : Number(f.kg),
    precioKg: f.precioKg === null || f.precioKg === undefined ? null : Number(f.precioKg),
    importe: Number(f.importe) || 0,
    ajuste: Boolean(f.ajuste),
  })),
});

/** Estado guardado → estado válido. Una factura anulada o rota no se muestra. */
export const normalizarEstado = (e) => {
  if (!e || typeof e !== 'object') return ESTADO_INICIAL;
  if (e.modo === 'apagada') return { ...ESTADO_INICIAL, modo: 'apagada', enviadoEn: Number(e.enviadoEn) || 0 };
  if (e.modo === 'factura' && e.factura && Array.isArray(e.factura.filas) && !e.factura.anulada) {
    return { modo: 'factura', factura: e.factura, enviadoEn: Number(e.enviadoEn) || 0 };
  }
  return { ...ESTADO_INICIAL, enviadoEn: Number(e.enviadoEn) || 0 };
};

/** Si una factura mostrada ya venció (para volver sola a las animaciones). */
export const facturaVencida = (estado, ahora = Date.now(), segundos = SEGUNDOS_FACTURA) =>
  estado.modo === 'factura' && ahora - (estado.enviadoEn || 0) >= segundos * 1000;

const letrasDe = (n) => String(Math.round(n));

/** Total dicho como lo diría una persona: "veintitrés mil quinientos pesos" se lo dejamos a la voz; acá va con cifras y centavos si hay. */
export const totalHablado = (total) => {
  const n = Math.abs(Number(total) || 0);
  const enteros = Math.floor(n);
  const centavos = Math.round((n - enteros) * 100);
  const base = `${enteros.toLocaleString('es-AR')} pesos`;
  return centavos ? `${base} con ${letrasDe(centavos)} centavos` : base;
};

/** Frase que dice la pantalla en voz alta al mostrar una factura. */
export const fraseFactura = (factura) => {
  const nombre = String(factura?.cliente || '').trim();
  const quien = nombre && !/^consumidor final$/i.test(nombre) ? nombre : '';
  const total = totalHablado(factura?.total);
  return quien ? `${quien}. El total a pagar es ${total}.` : `El total a pagar es ${total}.`;
};

/** Textos de las diapositivas fijas. Salen de los datos del negocio, nada inventado. */
export const textosFijos = () => ({
  horario: DATOS_LA_TRINIDAD.horario,
  direccion: DATOS_LA_TRINIDAD.direccion,
  telefono: DATOS_LA_TRINIDAD.telefono,
  whatsapp: DATOS_LA_TRINIDAD.whatsappPedidos,
});

/** Precio para la pantalla: sin centavos si es redondo ("$ 12.500"), con centavos si no. */
export const textoPrecio = (n) => (Number.isInteger(Number(n)) ? `$ ${Number(n).toLocaleString('es-AR')}` : pesos(n));
