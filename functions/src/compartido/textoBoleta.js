// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// "130 kg de carre, 12 kg de bondiola, pechito 30 kg" → renglones de boleta de venta.
// Usa el mismo lector de pedidos del bot (cortes, alias como "pernil" = jamón, errores de tipeo).
// La boleta es por kilo: un número sin unidad se toma como kilos, pero se avisa para que la persona lo confirme.
import { interpretarRespuesta } from './interpretarRespuesta.js';
import { normalizarNombre } from './nombres.js';
import { conSinonimosDeCortes } from './sinonimosCortes.js';

const UNIDAD_TEXTO = { u: 'unidades', caja: 'cajas', cajon: 'cajones', gancho: 'ganchos' };

/** El catálogo de productos de Facturación con la forma que espera el lector de pedidos. */
export const catalogoDeProductos = (productos = []) => conSinonimosDeCortes(productos).map((p) => ({
  id: p.id, nombre: p.descripcion, nombreNormalizado: normalizarNombre(p.descripcion), alias: p.alias || [],
}));

/**
 * Cada renglón: { texto, productoId, candidatos: [id], kg, aviso, listo }
 *   listo: tiene producto y kilos sin dudas. Si no, `aviso` dice en palabras simples qué revisar.
 */
export const leerTextoBoleta = (texto, productos = []) => {
  const catalogo = catalogoDeProductos(productos);
  const idDe = (nombre) => catalogo.find((c) => c.nombre === nombre)?.id || null;
  const { renglones } = interpretarRespuesta(texto, catalogo);
  return renglones
    .filter((r) => r.texto)
    .map((r) => {
      const productoId = r.corteId && r.seguridad !== 'revisar' ? r.corteId : (r.corteId && (r.match === 'alias' || r.match === 'exacto') ? r.corteId : null);
      const candidatos = (r.candidatos || []).map(idDe).filter(Boolean);
      let kg = null;
      let aviso = null;
      if (r.unidad === 'kg' && r.cantidad > 0) kg = r.cantidad;
      else if ((r.unidad === 'u' || r.unidad === null) && r.cantidad > 0) {
        kg = r.cantidad;
        aviso = 'No dice "kg": lo tomé como kilos.';
      } else if (r.cantidad > 0) aviso = `Dice ${r.cantidad} ${UNIDAD_TEXTO[r.unidad] || r.unidad}: escribí los kilos.`;
      else aviso = 'No encontré los kilos.';
      if (!productoId) aviso = candidatos.length ? 'No sé cuál de estos es: elegilo.' : 'No reconozco este producto: elegilo.';
      return { texto: r.texto, productoId, candidatos, kg, aviso, listo: Boolean(productoId && kg > 0 && !aviso) };
    });
};
