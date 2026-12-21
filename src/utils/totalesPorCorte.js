// Totales por corte de los pedidos de un día, para preparar en la planta ("¿cuántos carré hay hoy?").
// Lee los renglones de texto con el mismo intérprete que usa el bot, así los números coinciden.
import { interpretarRespuesta } from './interpretarRespuesta';

const UNIDADES = {
  u: ['u', 'u'], kg: ['kg', 'kg'], caja: ['caja', 'cajas'], cajon: ['cajón', 'cajones'], gancho: ['gancho', 'ganchos'],
};

const fmt = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/** { u: 34, kg: 45 } → "34 u · 45 kg" */
export const textoCantidades = (cantidades = {}) => Object.entries(cantidades)
  .filter(([, n]) => n > 0)
  .map(([unidad, n]) => {
    const [uno, varios] = UNIDADES[unidad] || [unidad, unidad];
    return `${fmt(n)} ${n === 1 ? uno : varios}`;
  })
  .join(' · ');

const textoRenglon = (r) => String(typeof r === 'string' ? r : r?.texto || '').trim();

/**
 * pedidos: [{ id, estado, renglones: [{ texto }] }]. Los entregados no cuentan (ya salieron).
 * Devuelve { cortes: [{ clave, corte, cantidades, pedidos: [id] }], sinReconocer: [{ pedidoId, texto }] },
 * ordenado de más a menos pedidos.
 */
export const totalesPorCorte = (pedidos = [], catalogo = [], { incluirEntregados = false } = {}) => {
  const porCorte = new Map();
  const sinReconocer = [];
  pedidos
    .filter((p) => incluirEntregados || p.estado !== 'entregado')
    .forEach((p) => {
      (p.renglones || []).map(textoRenglon).filter((t) => t && !t.startsWith('⚠')).forEach((texto) => {
        const leidos = interpretarRespuesta(texto, catalogo).renglones.filter((r) => r.corte && r.cantidad > 0);
        if (leidos.length === 0) {
          sinReconocer.push({ pedidoId: p.id, texto });
          return;
        }
        leidos.forEach((r) => {
          const clave = r.corteId || r.corte;
          const actual = porCorte.get(clave) || { clave, corte: r.corte, cantidades: {}, pedidos: new Set() };
          const unidad = r.unidad || 'u';
          actual.cantidades[unidad] = (actual.cantidades[unidad] || 0) + r.cantidad;
          actual.pedidos.add(p.id);
          porCorte.set(clave, actual);
        });
      });
    });
  const cortes = [...porCorte.values()]
    .map((c) => ({ ...c, pedidos: [...c.pedidos] }))
    .sort((a, b) => b.pedidos.length - a.pedidos.length || a.corte.localeCompare(b.corte, 'es'));
  return { cortes, sinReconocer };
};

/** Texto para copiar y mandar a la planta. */
export const textoParaPlanta = (fecha, { cortes, sinReconocer }) => [
  `Para preparar · ${fecha}`,
  '',
  ...cortes.map((c) => `${c.corte}: ${textoCantidades(c.cantidades)} (${c.pedidos.length} ${c.pedidos.length === 1 ? 'pedido' : 'pedidos'})`),
  ...(sinReconocer.length ? ['', 'Sin reconocer (revisar a mano):', ...sinReconocer.map((s) => `- ${s.texto}`)] : []),
].join('\n');
