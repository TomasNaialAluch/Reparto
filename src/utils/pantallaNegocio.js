// Segunda pantalla del negocio (la que mira el cliente). Lógica pura: qué se muestra y qué se dice en voz alta.
// La pantalla y el panel de control hablan por un canal del navegador (ver hooks/usePantallaNegocio.js).
// Nada de acá sale de la compu: no toca la base ni manda datos a ningún servidor.

import { DATOS_LA_TRINIDAD } from '../config/datosLaTrinidad';
import { datosComprobante, pesos } from './comprobanteNoFiscal';
import { esDeCuenta } from './ajustesBoleta';
import { kilosHablados, pesosHablados } from './numeroHablado';
import { CADA_CUANTO, normalizarPartes, partesIniciales } from './presentacion';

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
  // Modo publicidad: qué partes van, si habla, cada cuánto y con qué volumen (de 0 a 1, vale también para las boletas).
  partes: partesIniciales(),
  vozPublicidad: true,
  cadaMin: 10,
  volumen: 0.8,
  // Precios que se muestran. Los carga una persona: acá no hay ninguno de ejemplo para no mostrar un número falso.
  precios: [], // [{ id, nombre, precio }]
};

/** Estado de lo que se ve ahora. `modo`: 'carrusel' (publicidad), 'presentacion' (publicidad, arrancando ya y hablando), 'factura' o 'apagada'. */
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
    partes: normalizarPartes(g.partes),
    vozPublicidad: g.vozPublicidad !== false,
    cadaMin: CADA_CUANTO.some(([m]) => m === Number(g.cadaMin)) && g.cadaMin !== null ? Number(g.cadaMin) : AJUSTES_INICIALES.cadaMin,
    volumen: Number.isFinite(g.volumen) ? Math.min(1, Math.max(0, g.volumen)) : AJUSTES_INICIALES.volumen,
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

/**
 * Boleta → lo que ve el cliente. La pantalla la mira cualquiera que esté en el local: lo de la CUENTA (saldo anterior,
 * saldo a favor) no se muestra ni se dice. Si la boleta lo tiene, el total es el de la compra y se rotula así.
 * `conSaldo`: solo cuando el gerente lo pide para esa boleta.
 */
export const boletaParaPantalla = (boleta, { conSaldo = false } = {}) => {
  if (conSaldo) return { ...facturaParaPantalla(datosComprobante(boleta)), soloCompra: false };
  const ajustes = boleta?.ajustes || [];
  const tieneCuenta = ajustes.some(esDeCuenta);
  const datos = datosComprobante({ ...boleta, ajustes: ajustes.filter((a) => !esDeCuenta(a)), aPagar: tieneCuenta ? null : boleta?.aPagar ?? null });
  return { ...facturaParaPantalla(datos), soloCompra: tieneCuenta };
};

/** Estado guardado → estado válido. Una factura anulada o rota no se muestra. */
export const normalizarEstado = (e) => {
  if (!e || typeof e !== 'object') return ESTADO_INICIAL;
  if (e.modo === 'apagada') return { ...ESTADO_INICIAL, modo: 'apagada', enviadoEn: Number(e.enviadoEn) || 0 };
  if (e.modo === 'presentacion') return { ...ESTADO_INICIAL, modo: 'presentacion', enviadoEn: Number(e.enviadoEn) || 0 };
  if (e.modo === 'factura' && e.factura && Array.isArray(e.factura.filas) && !e.factura.anulada) {
    return { modo: 'factura', factura: e.factura, leer: ['todo', 'nada'].includes(e.leer) ? e.leer : 'total', enviadoEn: Number(e.enviadoEn) || 0 };
  }
  return { ...ESTADO_INICIAL, enviadoEn: Number(e.enviadoEn) || 0 };
};

/** Si una factura mostrada ya venció (para volver sola a las animaciones). */
export const facturaVencida = (estado, ahora = Date.now(), segundos = SEGUNDOS_FACTURA) =>
  estado.modo === 'factura' && ahora - (estado.enviadoEn || 0) >= segundos * 1000;

/** Frase que dice la pantalla en voz alta al mostrar una factura. */
export const fraseFactura = (factura) => {
  const nombre = String(factura?.cliente || '').trim();
  const rotulo = factura?.soloCompra ? 'El total de la compra es' : 'El total a pagar es';
  const quien = nombre && !/^consumidor final$/i.test(nombre) ? nombre : '';
  const total = pesosHablados(factura?.total);
  return quien ? `${quien}. ${rotulo} ${total}.` : `${rotulo} ${total}.`;
};

/** La boleta entera para leerla en voz alta: cliente, cada renglón y el total. */
export const lecturaCompleta = (factura) => {
  const nombre = String(factura?.cliente || '').trim();
  const renglones = (factura?.filas || []).map((f) => {
    const monto = `${f.importe < 0 ? 'menos ' : ''}${pesosHablados(f.importe)}`;
    return f.kg === null ? `${f.producto}: ${monto}.` : `${f.producto}, ${kilosHablados(f.kg)}: ${monto}.`;
  });
  const rotulo = factura?.soloCompra ? 'El total de la compra es' : 'El total a pagar es';
  return [nombre && !/^consumidor final$/i.test(nombre) ? `Boleta de ${nombre}.` : 'Tu boleta.', ...renglones, `${rotulo} ${pesosHablados(factura?.total)}.`].join(' ');
};

/** Textos de las diapositivas fijas. Salen de los datos del negocio, nada inventado.
 * El único teléfono que se muestra es el del bot: el fijo no va, para que los pedidos entren por el chat. */
export const textosFijos = () => ({
  horario: DATOS_LA_TRINIDAD.horario,
  direccion: DATOS_LA_TRINIDAD.direccion,
  whatsapp: DATOS_LA_TRINIDAD.whatsappPedidos,
});

/** Precio para la pantalla: sin centavos si es redondo ("$ 12.500"), con centavos si no. */
export const textoPrecio = (n) => (Number.isInteger(Number(n)) ? `$ ${Number(n).toLocaleString('es-AR')}` : pesos(n));
