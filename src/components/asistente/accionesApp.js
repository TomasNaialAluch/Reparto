// Acciones que el asistente prepara y la persona confirma en pantalla (mercadería y facturas).
// Acá está la lógica sin pantalla: usa las mismas reglas que Hoy y Facturación, así el asistente no inventa nada.
// Las escrituras reales se pasan por `deps` para poder probarlas con datos de mentira.
import { reconocerCorte } from '../../utils/cortes';
import { redondearKg } from '../../utils/pesadas';
import { idBoletaReparto, itemsParaFactura, nuevaBoleta, validarJuntar, estaAnulada } from '../../utils/boletasVenta';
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

/** ¿Cambió algo de lo que la persona revisó (total, tipo o renglones) entre que se mostró la factura y que la confirma? */
export const facturaCambio = (vista, actual) => {
  const huella = (p) => JSON.stringify([p.cliente?.id, p.tipo, p.ivaPct, Math.round(p.total * 100), p.items.map((i) => [i.descripcion, String(i.cantidad), String(i.precioUnit)])]);
  return huella(vista) !== huella(actual);
};

export const ejecutarFactura = async (preparada, deps) => {
  if (!preparada || preparada.problema) throw new Error(preparada?.problema || 'No hay factura para emitir.');
  return deps.emitirFactura({ boletas: preparada.boletas, facturaBase: preparada.facturaBase });
};

// ── Pedido, reparto, deuda, contacto, gasto y cheque ────────────────────────
// Todas validan de nuevo (la tarjeta viaja por el navegador) y escriben solo a través de `deps`.

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const montoOk = (n) => Number.isFinite(Number(n)) && Number(n) > 0 && Number(n) <= 1e10;

export const ejecutarPedido = async (datos, deps) => {
  const renglones = (datos?.renglones || []).map((r) => String(r || '').trim()).filter(Boolean);
  if (!String(datos?.cliente || '').trim()) throw new Error('Falta el cliente.');
  if (!FECHA.test(datos?.fecha || '')) throw new Error('La fecha no es válida.');
  if (!renglones.length) throw new Error('El pedido no tiene renglones.');
  const id = await deps.crearPedido({ fecha: datos.fecha, cliente: datos.cliente, clienteId: datos.clienteId || null, renglones, notas: datos.notas || '' });
  return { pedidoId: id };
};

export const ejecutarReparto = async (datos, deps) => {
  if (!FECHA.test(datos?.fecha || '')) throw new Error('La fecha no es válida.');
  // Los pedidos se miran de nuevo: si alguno ya entró a otro reparto o no existe, no se mueve.
  const pedidos = [];
  for (const p of datos.pedidos || []) {
    const actual = await deps.leerPedido(p.id);
    if (!actual) throw new Error(`El pedido de ${p.cliente} ya no existe.`);
    if (actual.repartoId) throw new Error(`El pedido de ${p.cliente} ya está en otro reparto.`);
    pedidos.push(p.id);
  }
  const existentes = await deps.repartosDelDia(datos.fecha);
  const numero = existentes.reduce((m, r) => Math.max(m, Number(r.numero) || 0), 0) + 1;
  const repartoId = await deps.crearReparto({ fecha: datos.fecha, numero, descripcion: datos.descripcion || '' });
  if (pedidos.length) await deps.asignarPedidos(repartoId, pedidos);
  return { repartoId, numero, pedidos: pedidos.length };
};

export const ejecutarDeuda = async (datos, deps) => {
  if (!['suma', 'resta'].includes(datos?.tipo)) throw new Error('El tipo no es válido.');
  if (!montoOk(datos?.monto)) throw new Error('El monto no es válido.');
  if (!FECHA.test(datos?.fecha || '')) throw new Error('La fecha no es válida.');
  if (!(await deps.existePersona(datos.personaId))) throw new Error(`${datos.persona} ya no está en Deudas.`);
  await deps.agregarMovimiento({ personaId: datos.personaId, tipo: datos.tipo, monto: Number(datos.monto), fecha: datos.fecha, descripcion: datos.descripcion || '' });
  return {};
};

export const ejecutarContacto = async (datos, deps) => {
  const nombre = String(datos?.nombre || '').trim();
  if (!nombre) throw new Error('Falta el nombre.');
  if (!datos.roles?.cliente && !datos.roles?.proveedor) throw new Error('Falta el rol (cliente o proveedor).');
  return deps.guardarContacto({ nombre, roles: datos.roles, telefono: datos.telefono || '', existenteId: datos.existenteId || null });
};

export const ejecutarGasto = async (datos, deps) => {
  if (!String(datos?.descripcion || '').trim()) throw new Error('Falta la descripción.');
  if (!montoOk(datos?.monto)) throw new Error('El monto no es válido.');
  if (!FECHA.test(datos?.fecha || '')) throw new Error('La fecha no es válida.');
  await deps.agregarGasto({ fecha: datos.fecha, descripcion: datos.descripcion.trim(), monto: Number(datos.monto) });
  return {};
};

export const ejecutarCheque = async (datos, deps) => {
  if (!String(datos?.librador || '').trim() && !String(datos?.nroCheque || '').trim()) throw new Error('Falta el librador o el número de cheque.');
  if (!montoOk(datos?.importe)) throw new Error('El importe no es válido.');
  const siguiente = (await deps.ultimoNumero()) + 1;
  await deps.agregarCheque({
    numero: siguiente,
    numeroInterno: String(siguiente),
    fechaEntrada: datos.fechaEntrada, librador: datos.librador || '', banco: datos.banco || '', nroCheque: datos.nroCheque || '',
    fechaCheque: datos.fechaCheque || '', importe: Number(datos.importe), fechaSalida: '', endosadoA: datos.endosadoA || '',
  });
  return { numero: siguiente };
};

/**
 * Fila de Mi Reparto que todavía no es boleta propia, a partir del reparto guardado (mismo armado que Facturación).
 * Devuelve null si el id no es de una fila de reparto o el reparto/fila ya no existe.
 */
export const filaRepartoDeId = (id, reparto, cliente) => {
  const m = /^reparto_([^_]+)_(.+)$/.exec(id || '');
  if (!m || !reparto) return null;
  const lista = reparto.clientes || reparto.clients || [];
  const i = lista.findIndex((c, k) => String(c.id ?? `pos${k}`) === m[2]);
  if (i < 0 || idBoletaReparto(m[1], m[2]) !== id) return null;
  const c = lista[i];
  return {
    id, origen: 'reparto', repartoId: m[1], itemRepartoId: m[2], fecha: reparto.date, clienteNombre: c.clientName || '',
    clienteId: cliente?.id || null, renglones: [], total: Number(c.billAmount) || 0, factura: null, soloMonto: true,
  };
};

// ── Boleta nueva (y su factura) armada por chat ─────────────────────────────

/** Revisa la ficha del cliente y arma la boleta (y la factura, si se pidió) con los precios de la tarjeta. */
const DISTINTO = 0.05; // con 5 % ya se avisa: $ 9.000 contra $ 8.500

/** El renglón con el precio que se escribió en la tarjeta. Si es el que ya se conocía, se dice de dónde sale. */
export const conPrecio = (r, precioKg) => ({
  ...r, precioKg, subtotal: Math.round(r.kg * precioKg * 100) / 100,
  fuente: !(precioKg > 0) ? 'falta' : precioKg === r.conocido?.precioKg ? r.conocido.fuente : 'indicado',
});

/** Cuánto cambia la boleta si el precio es bastante distinto del conocido; null si es parecido o no hay con qué comparar. */
export const precioDistinto = (r) => {
  const antes = r.conocido?.precioKg;
  if (!(antes > 0) || !(r.precioKg > 0) || Math.abs(r.precioKg - antes) / antes < DISTINTO) return null;
  return { antes, fuente: r.conocido.fuente, diferencia: Math.round((r.precioKg - antes) * r.kg * 100) / 100 };
};

export const prepararBoletaNueva = ({ datos, cliente }) => {
  if (!cliente) return { problema: 'No encuentro la ficha del cliente.' };
  const renglones = (datos?.renglones || []).map((r) => ({ producto: r.producto, productoId: r.productoId, kg: Number(r.kg), precioKg: Number(r.precioKg) }));
  if (!renglones.length) return { problema: 'No hay productos.' };
  const sinPrecio = renglones.filter((r) => !(r.precioKg > 0));
  if (sinPrecio.length) return { falta: `Escribí el precio por kg de ${sinPrecio.map((r) => r.producto).join(', ')}.` };
  const malo = renglones.find((r) => !(r.kg > 0) || r.kg > LIMITE_KG || !(r.precioKg > 0));
  if (malo) return { problema: `Los kilos o el precio de ${malo.producto} no son válidos.` };
  if (!FECHA.test(datos?.fecha || '')) return { problema: 'La fecha no es válida.' };
  const boleta = nuevaBoleta({ cliente, fecha: datos.fecha, renglones });
  const base = { boleta, renglones: boleta.renglones, subtotal: boleta.subtotal, total: boleta.total, facturar: !!datos.facturar, ivaPct: 0, iva: 0, totalFactura: boleta.total };
  if (!datos.facturar) return base;
  const ivaPct = Number(datos.ivaPct);
  if (![0, 10.5, 21].includes(ivaPct)) return { problema: 'El IVA no es válido.' };
  const faltan = faltantesParaFacturar(cliente);
  if (faltan.length) return { problema: `A ${cliente.nombre} le falta ${faltan.join(' y ')} en la ficha (Facturación → Clientes y precios). Completalo y volvé a pedírmelo, o pedime solo la boleta.` };
  const tipo = tipoFacturaSugerido(fiscalDeContacto(cliente).condicionIVA);
  const calculo = totalesFactura(itemsParaFactura([{ id: 'nueva', ...boleta }], []), ivaPct);
  return {
    ...base, tipo, ivaPct, iva: calculo.iva, totalFactura: calculo.total, items: calculo.items,
    facturaBase: { clienteId: cliente.id, clienteNombre: cliente.nombre, tipo, ivaPct, items: calculo.items, subtotal: calculo.subtotal, total: calculo.total, fecha: new Date().toISOString() },
  };
};

/**
 * Crea la boleta y, si corresponde, emite la factura. Si falla la factura, la boleta ya quedó creada: se devuelve
 * `facturaError` en vez de tirar, para que la tarjeta quede cerrada y un segundo toque no cree otra boleta igual.
 */
export const ejecutarBoletaNueva = async (prep, deps) => {
  if (!prep?.boleta) throw new Error(prep?.problema || prep?.falta || 'No hay nada para guardar.');
  const id = await deps.crearBoleta(prep.boleta);
  if (!prep.facturar) return { boletaId: id };
  try {
    const { numero } = await deps.emitirFactura({ boletas: [{ id, ...prep.boleta }], facturaBase: prep.facturaBase });
    return { boletaId: id, numero, tipo: prep.tipo };
  } catch (e) {
    return { boletaId: id, facturaError: e.message || 'error desconocido' };
  }
};
