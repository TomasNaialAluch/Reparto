// Pantalla de la planta: qué se lee en el monitor que ven los que preparan y pesan. Lógica pura.
// Solo cliente, cortes y kilos: nada de precios, saldos ni teléfonos.
import { kgDe, renglonesDe } from './avancePedido';
import { porConfirmar } from './avisos';
import { separarRenglon } from './interpretarRespuesta';
import { ORIGENES_CHAT, leerPedidoWeb } from './pedidosWeb';
import { nombreReparto } from './repartosPedidos';

const redondear = (n) => Math.round(n * 100) / 100;
export const textoKg = (n) => `${redondear(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`;

/** Kilos que se pidieron en un renglón ("20 kg bondiola" → 20). Null si pidió por pieza o no se entiende. */
export const kgPedidos = (texto) => {
  const { cantidad, unidad } = separarRenglon(texto);
  return unidad === 'kg' && cantidad > 0 ? cantidad : null;
};

const nombreDe = (p) => (ORIGENES_CHAT.includes(p.origen) ? leerPedidoWeb(p).nombre : p.cliente) || 'Sin nombre';

/** Un pedido → su tarjeta. Cada renglón está 'pesado' (con kilos), 'listo' (tildado sin kilos) o 'falta'. */
export const tarjetaPedido = (p, repartos = []) => {
  const renglones = renglonesDe(p).map((r) => {
    const kg = kgDe(r);
    return { id: r.id, texto: String(r.texto || ''), kg, estado: kg > 0 ? 'pesado' : r.hecha ? 'listo' : 'falta' };
  });
  const faltan = renglones.filter((r) => r.estado === 'falta').length;
  return {
    id: p.id, cliente: nombreDe(p), renglones, faltan, nota: String(p.notas || '').trim().slice(0, 160),
    kg: redondear(renglones.reduce((s, r) => s + r.kg, 0)),
    completo: !!p.boletaId || (renglones.length > 0 && faltan === 0),
    repartoId: p.repartoId || null, reparto: nombreReparto(repartos.find((r) => r.id === p.repartoId)),
  };
};

/** Lo que falta y lo que ya está, de varias tarjetas. */
export const resumenDe = (tarjetas) => {
  const pendientes = tarjetas.filter((t) => !t.completo).flatMap((t) => t.renglones.filter((r) => r.estado === 'falta'));
  const pedidos = pendientes.map((r) => kgPedidos(r.texto));
  return {
    cortes: tarjetas.reduce((s, t) => s + t.renglones.length, 0), pedidos: tarjetas.length, completos: tarjetas.filter((t) => t.completo).length,
    faltan: pendientes.length, kgFaltan: redondear(pedidos.reduce((s, k) => s + (k || 0), 0)), porPieza: pedidos.filter((k) => k === null).length,
    kg: redondear(tarjetas.reduce((s, t) => s + t.kg, 0)),
  };
};

/** "85 kg pedidos y 3 por pieza": cuánto falta pesar, según lo que se pidió. */
export const textoFaltan = ({ kgFaltan, porPieza }) => [
  kgFaltan > 0 ? `${textoKg(kgFaltan)} pedidos` : '', porPieza > 0 ? `${porPieza} por pieza` : '',
].filter(Boolean).join(' y ');

/**
 * Todo lo que va en pantalla para una orden ya de la planta (ver ordenPantalla.js).
 * Quedan afuera los que ya salieron, los cancelados y los del bot que nadie confirmó (esos se cuentan aparte).
 */
export const armarVista = (orden, pedidos = [], repartos = []) => {
  const vivos = [...pedidos].filter((p) => p.etiqueta !== 'descartado')
    .sort((a, b) => String(a.creada || '').localeCompare(String(b.creada || '')));
  const confirmados = vivos.filter((p) => !porConfirmar(p));
  const elegidos = orden.pedidosIds.length > 0;
  // Si se pidió ver un pedido puntual, se ve aunque ya haya salido.
  const base = elegidos ? confirmados.filter((p) => orden.pedidosIds.includes(p.id)) : confirmados.filter((p) => p.estado !== 'entregado');
  const enReparto = orden.repartoId ? base.filter((p) => p.repartoId === orden.repartoId) : base;
  const tarjetas = enReparto.map((p) => tarjetaPedido(p, repartos));
  const ordenados = [...repartos].sort((a, b) => (a.numero || 0) - (b.numero || 0));
  const grupos = [
    ...ordenados.map((r) => ({ id: r.id, nombre: nombreReparto(r), tarjetas: tarjetas.filter((t) => t.repartoId === r.id) })),
    { id: 'sin', nombre: 'Sin reparto', tarjetas: tarjetas.filter((t) => !repartos.some((r) => r.id === t.repartoId)) },
  ].filter((g) => g.id !== 'sin' || g.tarjetas.length);
  const reparto = orden.repartoId ? repartos.find((r) => r.id === orden.repartoId) : null;
  return {
    titulo: elegidos && tarjetas.length ? [...new Set(tarjetas.map((t) => t.cliente))].join(', ')
      : reparto ? nombreReparto(reparto) : orden.vista === 'repartos' ? 'Repartos' : 'Pedidos para preparar',
    // Primero lo que falta: lo completo queda al final y ocupa un solo renglón.
    tarjetas: elegidos ? tarjetas : [...tarjetas.filter((t) => !t.completo), ...tarjetas.filter((t) => t.completo)],
    grupos, detalle: elegidos, resumen: resumenDe(tarjetas),
    sinConfirmar: elegidos || reparto ? 0 : vivos.filter((p) => p.estado !== 'entregado').length - confirmados.filter((p) => p.estado !== 'entregado').length,
  };
};

// ── Hojas ───────────────────────────────────────────────────────────────────
// La pantalla no se puede bajar con el dedo: lo que no entra pasa a otra hoja, que rota sola.

/** Cuántos renglones de la pantalla ocupa un texto. Va de más antes que de menos: nada puede quedar tapado. */
const alto = (texto, porRenglon) => Math.max(1, Math.ceil(String(texto).length / porRenglon));

/** Pedido o reparto → bloque con filas. Un bloque completo (y sin `detalle`) no lleva filas: solo su encabezado. */
export const bloquesDe = (vista, orden) => (orden.vista === 'repartos'
  ? vista.grupos.map((g) => {
    const r = resumenDe(g.tarjetas);
    return {
      id: g.id, titulo: g.nombre, completo: r.pedidos > 0 && r.completos === r.pedidos, kg: r.kg,
      pie: r.pedidos ? `${r.completos} de ${r.pedidos} listos` : 'Todavía sin pedidos', pedidos: g.tarjetas.map((t) => t.id),
      filas: g.tarjetas.map((t) => ({ id: t.id, texto: t.cliente, estado: t.completo ? 'pesado' : 'falta', valor: t.completo ? textoKg(t.kg) : `${t.faltan === 1 ? 'Falta' : 'Faltan'} ${t.faltan}` })),
    };
  })
  : vista.tarjetas.map((t) => ({
    id: t.id, titulo: t.cliente, completo: t.completo, kg: t.kg, pie: orden.repartoId ? '' : t.reparto, pedidos: [t.id],
    filas: t.completo && !vista.detalle ? [] : [
      ...t.renglones.map((r) => ({ id: r.id, texto: r.texto, estado: r.estado, valor: { pesado: textoKg(r.kg), listo: 'Listo', falta: 'Falta' }[r.estado] })),
      ...(t.nota ? [{ id: 'nota', texto: t.nota, estado: 'nota', valor: '' }] : []),
    ],
  })));

/**
 * Reparte los bloques en hojas de `columnas` columnas con `altura` renglones cada una, en orden.
 * Un bloque que no entra en lo que queda pasa entero a la columna siguiente; si es más largo que una columna, se corta y sigue.
 */
export const armarHojas = (bloques, { columnas = 3, altura = 13, porRenglon = 24, encabezado = 2 } = {}) => {
  const listas = [[]];
  let usado = 0;
  const saltar = () => { listas.push([]); usado = 0; };
  bloques.forEach((b) => {
    const cabeza = encabezado + alto(b.titulo, porRenglon) - 1 + (b.pie ? 1 : 0);
    const filas = b.filas.map((f) => ({ ...f, alto: alto(f.texto, f.estado === 'nota' ? porRenglon + 10 : porRenglon) }));
    const total = cabeza + filas.reduce((s, f) => s + f.alto, 0);
    if (usado && usado + total > altura) saltar();
    let parte = { ...b, clave: b.id, sigue: false, filas: [] };
    listas.at(-1).push(parte);
    usado += cabeza;
    filas.forEach((f) => {
      if (usado + f.alto > altura && parte.filas.length) {
        saltar();
        parte = { ...b, clave: `${b.id}-${listas.length}`, sigue: true, filas: [] };
        listas.at(-1).push(parte);
        usado = cabeza;
      }
      parte.filas.push(f);
      usado += f.alto;
    });
  });
  const hojas = [];
  for (let i = 0; i < listas.length; i += columnas) hojas.push(listas.slice(i, i + columnas));
  return hojas;
};

/** Qué pedidos cambiaron entre dos lecturas (nuevos, kilos, renglones, reparto), para marcarlos y saltar a su hoja. */
export const cambiados = (antes, ahora) => {
  const huella = (p) => JSON.stringify([p.cliente, p.repartoId || null, p.estado, p.boletaId || null, p.notas || '', (p.renglones || []).map((r) => [r.id, r.texto, r.kg || '', !!r.hecha])]);
  const previo = new Map(antes.map((p) => [p.id, huella(p)]));
  return ahora.filter((p) => previo.get(p.id) !== huella(p)).map((p) => p.id);
};
