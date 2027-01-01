// Ganancia por vendedor y por canal, de una semana o de un mes. No toca Firebase: se prueba solo.
// Ganancia de una boleta = lo que se cobró − lo que costaron sus kilos. Si a una boleta le faltan los kilos o el costo de
// algún corte, NO se suma ni se inventa: queda aparte en `sinSumar`, para completarla.
import { filasDeReparto } from './boletasVenta';
import { normalizarNombre } from './nombres';
import { ventaDe } from './vendedores';

const plata = (n) => Math.round(n * 100) / 100;
const num = (v) => Number(v) || 0;

// ── Fechas (siempre 'aaaa-mm-dd', en hora local) ──
const aTexto = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const aFecha = (t) => { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const sumarDias = (t, n) => { const d = aFecha(t); d.setDate(d.getDate() + n); return aTexto(d); };
export const lunesDe = (t) => sumarDias(t, -((aFecha(t).getDay() + 6) % 7));
/** La fecha local de un momento guardado como ISO. */
const diaDe = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : aTexto(d); };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const corta = (t) => `${Number(t.slice(8))}/${Number(t.slice(5, 7))}`;

/** El período que contiene `fecha`, corrido `pasos` lugares. `hasta` es el primer día que ya no entra. */
export const periodoDe = (modo, fecha, pasos = 0) => {
  if (modo === 'mes') {
    const d = aFecha(fecha);
    const a = new Date(d.getFullYear(), d.getMonth() + pasos, 1, 12);
    return { modo, desde: aTexto(a), hasta: aTexto(new Date(a.getFullYear(), a.getMonth() + 1, 1, 12)), texto: `${MESES[a.getMonth()][0].toUpperCase()}${MESES[a.getMonth()].slice(1)} ${a.getFullYear()}`, corto: MESES[a.getMonth()].slice(0, 3) };
  }
  const desde = sumarDias(lunesDe(fecha), pasos * 7);
  return { modo, desde, hasta: sumarDias(desde, 7), texto: `Del ${corta(desde)} al ${corta(sumarDias(desde, 6))}`, corto: corta(desde) };
};
const dentro = (fecha, p) => { const f = String(fecha || '').slice(0, 10); return f >= p.desde && f < p.hasta; };

// ── Costos ──
/** Con qué se reconoce un corte: su ficha del catálogo (por id, nombre u otro nombre) o, si no está, lo que se escribió. */
export const armarClave = (cortes = []) => {
  const ids = new Set(cortes.map((c) => c.id));
  const porNombre = new Map();
  cortes.forEach((c) => (c.alias || []).forEach((a) => porNombre.set(normalizarNombre(a), c.id)));
  cortes.forEach((c) => porNombre.set(normalizarNombre(c.nombre), c.id)); // el nombre propio gana sobre el alias de otro
  return ({ productoId, nombre }) => {
    if (productoId && ids.has(productoId)) return productoId;
    const n = normalizarNombre(nombre);
    return porNombre.get(n) || (n ? `nombre-${n.replace(/[^a-z0-9]+/g, '-')}` : '');
  };
};

/**
 * Costo por kg de cada corte en cada fecha. Sale de lo que se pagó: el promedio de las compras de esa semana o, si esa semana
 * no se compró, el de la última semana en que sí. Si nunca se compró (por ejemplo, un corte que sale de despostar), el cargado a mano.
 */
export const armarCostos = ({ semanas = [], manuales = [], claveDe }) => {
  const compras = {}; // clave → { lunes → { kg, plata } }
  const sumar = (fecha, nombre, kg, precio) => {
    const clave = claveDe({ nombre });
    if (!clave || !fecha || !(kg > 0) || !(precio > 0)) return; // una compra sin precio no dice cuánto costó
    const s = ((compras[clave] ||= {})[lunesDe(fecha)] ||= { kg: 0, plata: 0 });
    s.kg += kg; s.plata += kg * precio;
  };
  semanas.forEach((s) => {
    const inicio = diaDe(s.fechaInicio);
    (s.mercaderia || []).forEach((e) => (e.cortes || []).forEach((c) => sumar(diaDe(e.timestamp) || inicio, c.corte, num(c.kg), num(c.precioKg))));
    (s.embutidos || []).forEach((e) => (e.embutidos || []).forEach((c) => sumar(diaDe(e.timestamp) || inicio, c.tipo || c.nombre, num(c.kg), num(c.precioKg))));
  });
  const aMano = Object.fromEntries(manuales.map((m) => [m.id, [...(m.precios || [])].sort((a, b) => a.desde.localeCompare(b.desde))]));
  return (clave, fecha) => {
    const lunes = lunesDe(String(fecha).slice(0, 10));
    const semana = Object.keys(compras[clave] || {}).filter((l) => l <= lunes).sort().at(-1);
    if (semana) return compras[clave][semana].plata / compras[clave][semana].kg;
    const lista = aMano[clave] || [];
    return (lista.filter((p) => p.desde <= String(fecha).slice(0, 10)).at(-1) || lista[0])?.precioKg ?? null;
  };
};

// ── La cuenta ──
/** Lo que dejó una boleta, o qué le falta: { ganancia, costo, kg } o { falta: 'kilos' | 'costo', cortes }. */
export const gananciaDeBoleta = (b, { claveDe, costoDe }) => {
  const renglones = (b.renglones || []).filter((r) => num(r.kg) > 0);
  if (!renglones.length) return { falta: 'kilos', cortes: [] };
  let costo = 0; let kg = 0; const cortes = [];
  renglones.forEach((r) => {
    const clave = claveDe({ productoId: r.productoId, nombre: r.producto });
    const c = costoDe(clave, b.fecha);
    if (c === null) cortes.push({ clave, nombre: r.producto }); else costo += c * num(r.kg);
    kg += num(r.kg);
  });
  return cortes.length ? { falta: 'costo', cortes } : { costo: plata(costo), ganancia: plata(num(b.total) - costo), kg };
};

/** Las ventas del período: boletas que valen y, de Mi Reparto, las que solo tienen el monto. */
export const ventasDelPeriodo = ({ boletas = [], repartos = [], periodo }) => {
  const sueltos = repartos.map((r) => { const lista = r.clientes || r.clients || []; return { ...r, clientes: lista.map((c, i) => ({ ...c, id: c.id ?? `pos${i}` })).filter((c) => !c.boletaId) }; });
  return [...boletas, ...filasDeReparto(sueltos, boletas)].filter((b) => !b.anulada && num(b.total) > 0 && dentro(b.fecha, periodo));
};

const vacio = () => ({ reparto: 0, local: 0, total: 0, ventas: 0, costo: 0, kg: 0 });

/**
 * La cuenta entera de un período. `fichaDe(boleta)` da el contacto; `vendedores` es la lista con los quitados.
 * `casa`: lo que es del negocio (La Trinidad, los vendedores cuya ganancia es del negocio y lo que todavía no tiene vendedor).
 */
export const cuentaDelPeriodo = ({ periodo, boletas, repartos, semanas = [], vendedores, fichaDe, claveDe, costoDe }) => {
  const porVendedor = {}; const porCliente = {}; const sinSumar = []; const faltaCosto = {};
  ventasDelPeriodo({ boletas, repartos, periodo }).forEach((b) => {
    const { vendedorId, canal } = ventaDe(b, fichaDe(b));
    const g = gananciaDeBoleta(b, { claveDe, costoDe });
    if (g.falta) {
      sinSumar.push({ id: b.id, fecha: b.fecha, cliente: b.clienteNombre, total: num(b.total), falta: g.falta, cortes: g.cortes.map((c) => c.nombre) });
      g.cortes.forEach((c) => { const f = (faltaCosto[c.clave] ||= { ...c, boletas: new Set() }); f.boletas.add(b.id); });
      return;
    }
    const id = vendedorId || 'sin';
    const v = (porVendedor[id] ||= vacio());
    const k = `${b.clienteId || b.clienteNombre}|${id}|${canal}`;
    const c = (porCliente[k] ||= { clave: k, cliente: b.clienteNombre, vendedorId, canal, kg: 0, ventas: 0, ganancia: 0 });
    v[canal] += g.ganancia; v.total += g.ganancia; v.ventas += num(b.total); v.costo += g.costo; v.kg += g.kg;
    c.kg += g.kg; c.ventas += num(b.total); c.ganancia += g.ganancia;
  });
  const esAparte = (id) => vendedores.find((v) => v.id === id)?.ganancia === 'suya';
  const filas = [...vendedores.filter((v) => !v.quitado || porVendedor[v.id]).map((v) => v.id), ...(porVendedor.sin ? ['sin'] : [])]
    .map((id) => ({ id, aparte: esAparte(id), ...Object.fromEntries(Object.entries(porVendedor[id] || vacio()).map(([k, n]) => [k, plata(n)])) }));
  const gastos = plata(semanas.reduce((s, w) => s + (w.gastos || []).filter((x) => dentro(x.fecha || diaDe(x.timestamp || w.fechaInicio), periodo)).reduce((a, x) => a + num(x.monto), 0), 0));
  const sueldos = plata(semanas.filter((w) => dentro(diaDe(w.fechaInicio), periodo)).reduce((s, w) => s + (w.empleados || []).reduce((a, e) => a + num(e.sueldoSemanal), 0), 0));
  const suma = (lista, k) => plata(lista.reduce((s, f) => s + f[k], 0));
  const casa = suma(filas.filter((f) => !f.aparte), 'total');
  return {
    filas, casa, total: suma(filas, 'total'), gastos, sueldos, queda: plata(casa - gastos - sueldos),
    // Lo que cada vendedor con ganancia aparte sacó de La Trinidad, al costo (lo que compra afuera lo paga él).
    sacado: filas.filter((f) => f.aparte && vendedores.find((v) => v.id === f.id)?.mercaderia !== 'afuera').map((f) => ({ id: f.id, costo: f.costo })),
    clientes: Object.values(porCliente).map((c) => ({ ...c, kg: plata(c.kg), ventas: plata(c.ventas), ganancia: plata(c.ganancia) })).sort((a, b) => b.ganancia - a.ganancia),
    sinSumar: sinSumar.sort((a, b) => b.total - a.total),
    faltaCosto: Object.values(faltaCosto).map(({ boletas: bs, ...c }) => ({ ...c, boletas: bs.size })).sort((a, b) => b.boletas - a.boletas),
  };
};
