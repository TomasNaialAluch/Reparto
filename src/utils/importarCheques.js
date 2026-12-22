// Importar cheques desde la planilla "Libro de Cheques" (xlsx): limpieza, filtro por fecha y comparación con el libro.
import { dateToLocalString } from './date';

const COMILLA = /^["”“']\s*!?$/; // "igual que arriba" (a veces con un "!" pegado)
const esComilla = (v) => typeof v === 'string' && COMILLA.test(v.trim());
const vacio = (v) => v === null || v === undefined || (typeof v === 'string' && !v.trim());

const sinTildes = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const clave = (s) => sinTildes(s).toLowerCase().replace(/[^a-z0-9]/g, '');

const BANCOS = {
  credicopp: 'Credicoop', crecicoop: 'Credicoop', bbva: 'BBVA', bnco: null,
  bancoprovincia: 'Provincia', bncoprovincia: 'Provincia', pcia: 'Provincia',
  bancopatagonia: 'Patagonia', patagonioa: 'Patagonia', bancopatagonio: 'Patagonia',
  bancodelanacionargentina: 'Nacion', nacion: 'Nacion',
  galiicia: 'Galicia', galia: 'Galicia', supercvielle: 'Supervielle',
};
const LIBRADORES = {
  mtango: 'Madero Tango', maderotango: 'Madero Tango', eeuu: 'EEUU', lavega: 'La Vega',
};

const capitalizar = (s) => s.toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase());

export const normalizarBanco = (v) => {
  if (vacio(v)) return '';
  const t = String(v).trim().replace(/\s+/g, ' ');
  const alias = BANCOS[clave(t)];
  if (alias) return alias;
  return /^\d+$/.test(t) ? t : capitalizar(t);
};

export const normalizarLibrador = (v) => {
  if (vacio(v)) return '';
  const t = String(v).trim().replace(/\s+/g, ' ');
  const alias = LIBRADORES[clave(t)];
  return alias || (/^\d+$/.test(t) ? t : capitalizar(t));
};

export const normalizarPersona = (v) => {
  if (vacio(v)) return '';
  const t = String(v).trim().replace(/\s+/g, ' ');
  const alias = { deluca: 'De Luca', facu: 'Facundo' }[clave(t)];
  return alias || capitalizar(t);
};

const ANIO_MIN = 2020;
const ANIO_MAX = 2035;
const valida = (d) => d instanceof Date && !Number.isNaN(d.getTime()) && d.getFullYear() >= ANIO_MIN && d.getFullYear() <= ANIO_MAX;

const armar = (d, m, a) => {
  const f = new Date(a, m - 1, d);
  return f.getFullYear() === a && f.getMonth() === m - 1 && f.getDate() === d && valida(f) ? f : null;
};

/**
 * Valor de una celda de fecha → { fecha: 'YYYY-MM-DD' | '', corregida, problema }.
 * Arregla lo evidente (año 0204 → 2024, 5112026 → 5/11/2026); lo dudoso se deja vacío y se marca.
 */
export const leerFecha = (v) => {
  if (vacio(v)) return { fecha: '' };
  if (v instanceof Date) return valida(v) ? { fecha: dateToLocalString(v) } : { fecha: '', problema: 'fecha fuera de rango' };
  const texto = String(typeof v === 'number' ? Math.trunc(v) : v).trim();
  if (/^\d{7,8}$/.test(texto)) { // ddmyyyy sin barras
    const a = Number(texto.slice(-4));
    const resto = texto.slice(0, -4);
    const opciones = resto.length === 3 ? [[resto[0], resto.slice(1)], [resto.slice(0, 2), resto[2]]] : [[resto.slice(0, 2), resto.slice(2)]];
    const f = opciones.map(([d, m]) => armar(Number(d), Number(m), a)).filter(Boolean);
    if (f.length === 1) return { fecha: dateToLocalString(f[0]), corregida: true };
    return { fecha: '', problema: `fecha dudosa (${texto})` };
  }
  const m = texto.match(/^(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{3,4})\D?$/);
  if (m) {
    let anio = Number(m[3]);
    if (/^02\d\d$/.test(m[3]) && m[3][3] >= '4' && m[3][3] <= '9') anio = Number(`20${m[3][3] === '4' ? '24' : '2' + m[3][3]}`);
    const f = armar(Number(m[1]), Number(m[2]), anio);
    if (f) return { fecha: dateToLocalString(f), corregida: true };
  }
  return { fecha: '', problema: `fecha dudosa (${texto})` };
};

const aImporte = (v) => {
  if (typeof v === 'number') return v;
  if (vacio(v) || esComilla(v)) return 0;
  const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.'));
  return Number.isNaN(n) ? 0 : n;
};

/** Cantidad de meses hacia atrás desde `hoy` (Date) → Date de corte. */
export const fechaCorte = (hoy, meses = 6) => {
  const c = new Date(hoy.getFullYear(), hoy.getMonth() - meses, hoy.getDate());
  return c;
};

/**
 * Filas de la planilla (la primera es el encabezado) → cheques limpios.
 * Las comillas ("igual que arriba") se completan con la fila anterior, aunque esa fila quede fuera del período.
 * `desde`: Date; solo se devuelven los cheques con fecha de entrada igual o posterior.
 */
export const leerPlanilla = (filas, { desde } = {}) => {
  const salida = [];
  let arriba = { fechaEntrada: '', librador: '', banco: '', importe: 0, fechaSalida: '', endosadoA: '', fechaCheque: '' };
  for (const fila of filas.slice(1)) {
    const interno = fila[0];
    if (typeof interno !== 'number') continue; // rótulos como "Agrupados hasta", filas sueltas o vacías
    const [, entrada, libr, banco, nro, fCheque, imp, salidaRaw, endRaw] = fila;
    const heredar = (v, previo) => (esComilla(v) ? previo : v);
    const problemas = [];

    // Fecha de salida y endosado a veces vienen cruzados (fecha en "Endosado a", nombre en "Fecha de salida").
    let fSalidaRaw = heredar(salidaRaw, arriba.fechaSalidaRaw);
    let endosadoRaw = heredar(endRaw, arriba.endosadoRaw);
    if ((endosadoRaw instanceof Date || (typeof endosadoRaw === 'number')) && typeof fSalidaRaw === 'string' && !esComilla(fSalidaRaw)) {
      [fSalidaRaw, endosadoRaw] = [endosadoRaw, fSalidaRaw];
    }
    // En las filas nuevas el nombre de quien lo recibió está en la columna "Fecha de salida".
    if (typeof fSalidaRaw === 'string' && !esComilla(fSalidaRaw) && !/\d/.test(fSalidaRaw) && vacio(endosadoRaw)) {
      [fSalidaRaw, endosadoRaw] = ['', fSalidaRaw];
    }
    const entradaRaw = heredar(entrada, arriba.entradaRaw);
    const libradorRaw = heredar(libr, arriba.libradorRaw);
    const bancoRaw = heredar(banco, arriba.bancoRaw);
    const impHeredado = esComilla(imp) ? arriba.importe : aImporte(imp);
    const fChequeRaw = heredar(fCheque, arriba.fChequeRaw);

    const fe = leerFecha(entradaRaw);
    const fc = leerFecha(fChequeRaw);
    const fs = leerFecha(fSalidaRaw);
    const fechasCorregidas = [fe, fc, fs].some((x) => x.corregida);
    [['entrada', fe], ['del cheque', fc], ['de salida', fs]].forEach(([n, x]) => x.problema && problemas.push(`Fecha ${n}: ${x.problema.replace('fecha ', '')}`));
    if (typeof fSalidaRaw === 'string' && fs.problema === undefined && !fs.fecha && !vacio(fSalidaRaw)) problemas.push('Fecha de salida ilegible');

    arriba = { entradaRaw, libradorRaw, bancoRaw, importe: impHeredado, fSalidaRaw, fechaSalidaRaw: fSalidaRaw, endosadoRaw, fChequeRaw };

    const nroCheque = vacio(nro) ? '' : String(typeof nro === 'number' ? Math.trunc(nro) : nro).trim();
    const cheque = {
      numero: Math.trunc(interno),
      numeroInterno: String(Math.trunc(interno)),
      fechaEntrada: fe.fecha,
      librador: normalizarLibrador(libradorRaw),
      banco: normalizarBanco(bancoRaw),
      nroCheque,
      fechaCheque: fc.fecha,
      importe: impHeredado,
      fechaSalida: fs.fecha,
      endosadoA: normalizarPersona(endosadoRaw instanceof Date ? '' : endosadoRaw),
    };
    if (!cheque.importe) problemas.push('Sin importe');
    if (!nroCheque) problemas.push('Sin N° de cheque');
    if (!cheque.fechaEntrada) problemas.push('Sin fecha de entrada');
    if (fechasCorregidas) problemas.push('Fecha corregida (revisar)');
    if (desde && cheque.fechaEntrada && cheque.fechaEntrada < dateToLocalString(desde)) continue;
    if (desde && !cheque.fechaEntrada) continue;
    salida.push({ ...cheque, problemas });
  }
  return salida;
};

const llave = (c) => `${clave(c.banco)}|${String(c.nroCheque).replace(/^0+/, '')}`;

/**
 * Compara con lo que ya está en el libro.
 * - `nuevos`: se pueden cargar tal cual.
 * - `yaCargados`: mismo banco y N° de cheque que uno existente (o repetido dentro de la planilla).
 * - `revisar`: falta algo o se corrigió una fecha; se cargan solo si se tildan.
 * Si el N° interno ya lo usa otro cheque, el nuevo recibe el siguiente número libre.
 */
export const clasificar = (cheques, existentes) => {
  const vistos = new Map(existentes.map((e) => [llave({ banco: e.banco || '', nroCheque: e.nroCheque || '' }), e]));
  const internos = new Set(existentes.map((e) => e.numero));
  let proximo = Math.max(0, ...existentes.map((e) => e.numero || 0)) + 1;
  const nuevos = [];
  const yaCargados = [];
  const revisar = [];
  for (const c of cheques) {
    const k = llave(c);
    const sinDatos = !c.nroCheque || !c.importe;
    if (c.nroCheque && vistos.has(k)) { yaCargados.push(c); continue; }
    if (c.nroCheque) vistos.set(k, c);
    let numero = c.numero;
    const cambio = internos.has(numero);
    if (cambio) { numero = proximo; }
    internos.add(numero);
    proximo = Math.max(proximo, numero + 1);
    const final = { ...c, numero, numeroInterno: String(numero), numeroOriginal: c.numero, problemas: [...c.problemas, ...(cambio ? [`N° interno ${c.numero} ya usado: se carga como ${numero}`] : [])] };
    (sinDatos || c.problemas.length ? revisar : nuevos).push(final);
  }
  return { nuevos, yaCargados, revisar };
};
