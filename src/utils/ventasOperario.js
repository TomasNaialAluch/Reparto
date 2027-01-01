// Ventas que carga el operario y kilos que va anotando, para que los mire un gerente. No toca Firebase: se prueba solo.
//
// La venta es un pedido más (`pedidos`), con `origen: 'operario'`, ya pesado y sin precios, y además:
//   revision: { estado: 'pendiente' | 'aprobada', por, nombre, en, enviado: [{ texto, kg }], aprobo?, aproboEn?, destino? }
//   `enviado` es lo que mandó el operario, tal cual: si el gerente corrige algo, se puede comparar.
// Los kilos que anota en cualquier pedido quedan también en:
//   cargaOperario: { por, nombre, en, pesos: { [renglonId]: { kg, antes } } }   → un solo aviso por pedido, que se completa.
import { kgDe, renglonesDe } from './avancePedido';
import { aMillis } from './avisos';
import { leerPrecio } from './datosFiscales';
import { pareceRaro } from './stockReal';

export const ORIGEN_OPERARIO = 'operario';
export const faltaRevisar = (pedido) => pedido?.revision?.estado === 'pendiente';

/** Los kilos que pide el renglón ("20 kg Bondiola" → 20), o null si no los dice. */
export const kgPedidos = (texto) => {
  const n = leerPrecio(/^\s*([\d.,]+)\s*(kg|kilos?)\b/i.exec(String(texto || ''))?.[1]);
  return n > 0 ? n : null;
};

export const kilosDe = (pedido) => Math.round(renglonesDe(pedido).reduce((a, r) => a + (kgDe(r) > 0 ? kgDe(r) : 0), 0) * 1000) / 1000;

/** Primero la que espera hace más. */
export const ventasPorRevisar = (pedidos) => pedidos.filter((p) => faltaRevisar(p) && !p.boletaId)
  .sort((a, b) => aMillis(a.revision.en) - aMillis(b.revision.en));

/** Un grupo por pedido, lo último arriba: { id, cliente, nombre, momento, pesos: [{ id, texto, kg, antes, raro }], raros }. */
export const gruposDeCarga = (pedidos) => pedidos.filter((p) => p.cargaOperario).map((p) => {
  const { nombre, en, pesos: anotados = {} } = p.cargaOperario;
  const pesos = renglonesDe(p).filter((r) => anotados[r.id]).map((r) => {
    const { kg, antes } = anotados[r.id];
    return { id: r.id, texto: r.texto, kg, antes: antes || '', raro: pareceRaro(leerPrecio(kg), kgPedidos(r.texto)) };
  });
  return { id: p.id, cliente: p.cliente, nombre: nombre || '', momento: aMillis(en), pesos, raros: pesos.filter((x) => x.raro).length };
}).filter((g) => g.pesos.length).sort((a, b) => b.momento - a.momento);

/** Lo que el operario mandó y ya no está igual, para mostrarlo en la revisión: textos como "Bondiola: mandó 12 kg". */
export const cambiosContraLoMandado = (enviado = [], ahora = []) => {
  const clave = (x) => `${x.texto}|${leerPrecio(x.kg)}`;
  const quedan = ahora.map(clave);
  return enviado.filter((x) => { const i = quedan.indexOf(clave(x)); if (i >= 0) quedan.splice(i, 1); return i < 0; }).map((x) => `${x.texto}: mandó ${x.kg} kg`);
};

/** Para saber si alguien tocó la venta mientras el gerente la miraba. */
export const huella = (pedido) => JSON.stringify([pedido.cliente, renglonesDe(pedido).map((r) => [r.id, r.texto, r.kg || ''])]);
