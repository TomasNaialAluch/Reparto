// Acciones que el asistente prepara y la persona confirma en pantalla (mercadería y facturas).
// Acá está la lógica sin pantalla: usa las mismas reglas que Hoy y Facturación, así el asistente no inventa nada.
// Las escrituras reales se pasan por `deps` para poder probarlas con datos de mentira.
import { reconocerCorte } from '../../utils/cortes';
import { redondearKg } from '../../utils/pesadas';
import { itemsParaFactura, validarJuntar, estaAnulada } from '../../utils/boletasVenta';
import { faltantesParaFacturar, fiscalDeContacto, tipoFacturaSugerido } from '../../utils/datosFiscales';

const LIMITE_KG = 5000;

// ── Mercadería ──────────────────────────────────────────────────────────────

/** Qué se va a cargar, con lo que se reconoce y lo que quedará para revisar al ingresar (igual que en Hoy). */
export const vistaMercaderia = (datos, catalogo = []) => {
  const lineas = (datos.lineas || []).map((l) => {
    const rec = reconocerCorte(l.texto, catalogo) || { corteId: null, corte: null, match: 'nuevo', candidatos: [] };
    return { texto: l.texto, kg: redondearKg(l.kg), rec, reconocido: !!rec.corteId };
  });
  return {
    lineas,
    totalKg: redondearKg(lineas.reduce((a, l) => a + l.kg, 0)),
    sinReconocer: lineas.filter((l) => !l.reconocido).length,
  };
};

/** Valida de nuevo (la tarjeta viaja por el navegador) y carga la pesada. Devuelve { pesadaId, agregadaA }. */
export const ejecutarMercaderia = async (datos, catalogo, deps) => {
  if (!datos?.proveedor || !datos?.fecha) throw new Error('Faltan datos de la mercadería.');
  const { lineas } = vistaMercaderia(datos, catalogo);
  if (!lineas.length) throw new Error('No hay cortes para cargar.');
  if (lineas.some((l) => !(l.kg > 0) || l.kg > LIMITE_KG || !l.texto)) throw new Error('Hay un corte o unos kilos que no son válidos.');

  const abierta = await deps.buscarPesadaAbierta({ fecha: datos.fecha, proveedorId: datos.proveedorId, proveedor: datos.proveedor });
  const pesadaId = abierta?.id || await deps.crearPesada({ fecha: datos.fecha, proveedor: datos.proveedor, proveedorId: datos.proveedorId || null, remitoNumero: datos.remito || '' });
  const items = lineas.map((l) => deps.armarItem({ texto: l.texto, corteId: l.rec.corteId, corte: l.rec.corte, kg: l.kg, match: l.rec.match, candidatos: l.rec.candidatos || [] }));
  await deps.agregarItems(pesadaId, items);
  return { pesadaId, agregadaA: abierta ? abierta.id : null, cantidad: items.length };
};

// ── Factura ────────────────────────────────────────────────────────────────

/** Totales exactamente como los muestra Facturación: los precios de la boleta son netos y el IVA se suma encima. */
export const totalesFactura = (items, ivaPct) => {
  const filas = items.map((i) => ({ ...i, prTotal: (parseFloat(i.cantidad) || 0) * (parseFloat(i.precioUnit) || 0) }));
  const subtotal = filas.reduce((a, i) => a + i.prTotal, 0);
  const iva = subtotal * (ivaPct / 100);
  return { items: filas, subtotal, iva, total: subtotal + iva };
};

/**
 * Revisa las boletas y la ficha del cliente tal como están AHORA en la base y arma la factura.
 * Devuelve { problema } si no se puede, o { boletas, cliente, tipo, ivaPct, items, subtotal, iva, total, facturaBase }.
 */
export const prepararFactura = ({ datos, boletas, cliente }) => {
  const ivaPct = Number(datos?.ivaPct);
  if (![0, 10.5, 21].includes(ivaPct)) return { problema: 'El IVA no es válido.' };
  if (!cliente) return { problema: 'No encuentro la ficha del cliente.' };
  if (boletas.length !== (datos.boletaIds || []).length) return { problema: 'Alguna boleta ya no existe.' };
  const anulada = boletas.find(estaAnulada);
  if (anulada) return { problema: `La boleta del ${anulada.fecha} está anulada.` };
  const distintaFicha = boletas.find((b) => b.clienteId && b.clienteId !== cliente.id);
  if (distintaFicha) return { problema: 'Las boletas son de otro cliente.' };
  const mal = validarJuntar(boletas);
  if (mal) return { problema: mal };
  const faltan = faltantesParaFacturar(cliente);
  if (faltan.length) return { problema: `A ${cliente.nombre} le falta ${faltan.join(' y ')} en la ficha (Facturación → Clientes y precios). Completalo y volvé a pedírmelo.` };

  const tipo = tipoFacturaSugerido(fiscalDeContacto(cliente).condicionIVA);
  const calculo = totalesFactura(itemsParaFactura(boletas, []), ivaPct);
  if (!(calculo.total > 0)) return { problema: 'El total da cero: no se puede facturar.' };
  return {
    boletas, cliente, tipo, ivaPct, ...calculo,
    facturaBase: {
      clienteId: cliente.id, clienteNombre: cliente.nombre, tipo, ivaPct,
      items: calculo.items, subtotal: calculo.subtotal, total: calculo.total, fecha: new Date().toISOString(),
    },
  };
};

export const ejecutarFactura = async (preparada, deps) => {
  if (!preparada || preparada.problema) throw new Error(preparada?.problema || 'No hay factura para emitir.');
  return deps.emitirFactura({ boletas: preparada.boletas, facturaBase: preparada.facturaBase });
};
