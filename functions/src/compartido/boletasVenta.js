// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Boleta de VENTA: lo que La Trinidad le lleva a un cliente (no confundir con la boleta de INGRESO,
// que es lo que un proveedor le entrega a La Trinidad y nunca se factura).
//
// Una sola boleta por venta. Hay dos orígenes:
//  - 'reparto': viene de Mi Reparto (solo cliente y monto). Su id es fijo (`reparto_{repartoId}_{itemId}`),
//    así que no se puede crear dos veces ni facturar dos veces.
//  - 'facturacion': se crea en Facturación con renglones en kg y precio por kg de la ficha.
// Cuando se factura, la boleta guarda `factura: { id, numero, tipo }`. Si la factura se anula, `factura` vuelve a null.
import { totalizar } from './datosFiscales.js';
import { esDeCuenta, rotuloAjuste, sumaCuenta, sumaVenta } from './ajustesBoleta.js';

const fechaCorta = (f) => { const [y, m, d] = String(f || '').slice(0, 10).split('-'); return d && m ? `${d}/${m}/${y}` : String(f || ''); };

export const idBoletaReparto = (repartoId, itemId) => `reparto_${repartoId}_${itemId}`;

/**
 * Filas de Mi Reparto que todavía NO tienen boleta de venta propia.
 * (Las que ya la tienen se muestran desde la boleta, no desde el reparto: así no se duplican.)
 */
export const filasDeReparto = (repartos = [], boletas = []) => {
  const existentes = new Set(boletas.map((b) => b.id));
  const filas = [];
  repartos.forEach((r) => {
    // Repartos viejos pueden guardar `clients` y filas sin id: se usa la posición para que igual tengan boleta estable.
    (r.clientes || r.clients || []).forEach((c, i) => {
      const itemId = c.id ?? `pos${i}`;
      const id = idBoletaReparto(r.id, itemId);
      if (existentes.has(id) || (c.boletaId && existentes.has(c.boletaId))) return; // ya es una boleta (la lista del reparto se armó desde Pedidos)
      const monto = Number(c.billAmount) || 0;
      filas.push({
        id, origen: 'reparto', repartoId: r.id, itemRepartoId: itemId,
        fecha: r.date, clienteNombre: c.clientName || '', clienteId: null,
        renglones: [], total: monto, factura: null, soloMonto: true,
      });
    });
  });
  return filas;
};

/** Boletas guardadas + filas de Mi Reparto aún no tomadas, de la más nueva a la más vieja. */
export const listaDeBoletas = (repartos, boletas) =>
  [...boletas.map((b) => ({ ...b, soloMonto: b.origen === 'reparto' && !(b.renglones || []).length })), ...filasDeReparto(repartos, boletas)]
    .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

export const estaFacturada = (b) => !!b?.factura?.id;

/** Una boleta anulada queda en la lista marcada, pero no suma a los totales ni se puede facturar. */
export const estaAnulada = (b) => Boolean(b?.anulada);

/** Una fila de Mi Reparto que todavía no es una boleta propia (solo monto, sin documento): no se edita, anula ni borra. */
const esFilaSinDocumento = (b) => Boolean(b?.soloMonto) && !b?.createdAt;

/** Por qué NO se puede editar (texto simple), o '' si se puede. */
export const motivoNoEditable = (b) => {
  if (!b) return 'No hay boleta.';
  if (estaFacturada(b)) return 'Ya está facturada: no se puede editar.';
  if (estaAnulada(b)) return 'Está anulada: no se puede editar.';
  if (esFilaSinDocumento(b)) return 'Es un monto de Mi Reparto: cargale los kilos para editarla.';
  return '';
};

/** Por qué NO se puede anular, o ''. */
export const motivoNoAnulableBoleta = (b) => {
  if (!b) return 'No hay boleta.';
  if (estaFacturada(b)) return 'Ya está facturada: se anula la factura, no la boleta.';
  if (estaAnulada(b)) return 'Ya está anulada.';
  if (esFilaSinDocumento(b)) return 'Es un monto de Mi Reparto: todavía no es una boleta propia.';
  return '';
};

/** Por qué NO se puede borrar (solo para errores), o ''. Una boleta facturada nunca se borra. */
export const motivoNoBorrable = (b) => {
  if (!b) return 'No hay boleta.';
  if (estaFacturada(b)) return 'Está facturada: no se borra.';
  if (esFilaSinDocumento(b)) return 'Es un monto de Mi Reparto: no es una boleta propia.';
  return '';
};

/** Aviso para quien edita o anula una boleta que ya salió hacia el cliente (envío o link), o ''. */
export const avisoYaEnviada = (b) => {
  const envios = Array.isArray(b?.envios) ? b.envios.length : 0;
  if (envios > 0 || b?.link) return `Esta boleta ya se ${b?.link && !envios ? 'compartió con un link' : 'envió al cliente'}. Si la cambiás, el cliente puede tener la versión anterior.`;
  return '';
};

/** Por qué NO se puede facturar esta boleta (texto simple), o '' si se puede. */
export const motivoNoFacturable = (b) => {
  if (!b) return 'No hay boleta.';
  if (estaAnulada(b)) return 'Está anulada: no se puede facturar.';
  if (estaFacturada(b)) return `Ya tiene la factura ${b.factura.numero ?? ''}`.trim();
  if (!(Number(b.total) > 0)) return 'La boleta no tiene monto.';
  return '';
};

/** Datos de una boleta nueva creada en Facturación (renglones en kg). */
export const nuevaBoleta = ({ cliente, fecha, renglones, ajustes = [] }) => {
  const { renglones: r, total: subtotal } = totalizar(renglones.filter((x) => Number(x.kg) > 0 && Number(x.precioKg) > 0));
  const total = Math.round((subtotal + sumaVenta(ajustes)) * 100) / 100;
  const cuenta = ajustes.some(esDeCuenta) ? { aPagar: Math.round((total + sumaCuenta(ajustes)) * 100) / 100 } : {};
  return {
    origen: 'facturacion', clienteId: cliente.id, clienteNombre: cliente.nombre,
    fecha, renglones: r, ajustes, subtotal, total, ...cuenta, factura: null,
  };
};

/** Juntar varias boletas en una sola factura: mismo cliente y ninguna ya facturada. */
export const validarJuntar = (boletas = []) => {
  if (boletas.length === 0) return 'Elegí al menos una boleta.';
  const ya = boletas.find(estaFacturada);
  if (ya) return `La boleta del ${ya.fecha} ya está facturada.`;
  const clientes = new Set(boletas.map((b) => b.clienteId || `n:${String(b.clienteNombre).trim().toLowerCase()}`));
  if (clientes.size > 1) return 'Todas las boletas tienen que ser del mismo cliente.';
  return '';
};

/** Renglones de la factura a partir de boletas: con detalle en kg si lo tienen, o uno solo por el monto. */
export const ajustesDe = (boletas = []) => boletas.flatMap((b) => (b.ajustes || []).map((a, i) => ({ ...a, clave: `${b.id}:${i}` })).filter((a) => !esDeCuenta(a)));

/** `excluidos` = claves (boletaId:posición) de ajustes que NO van a la factura; la boleta no se toca. */
export const itemsParaFactura = (boletas = [], excluidos = []) => boletas.flatMap((b) => {
  if ((b.renglones || []).length) {
    const filas = b.renglones.map((r) => ({
      codigo: '', descripcion: r.producto, cantidad: String(r.kg), precioUnit: String(r.precioKg), unidad: 'kg',
    }));
    const extra = (b.ajustes || []).map((a, i) => ({ a, clave: `${b.id}:${i}` })).filter(({ a, clave }) => !esDeCuenta(a) && !excluidos.includes(clave))
      .map(({ a }) => ({ codigo: '', descripcion: rotuloAjuste(a), cantidad: '1', precioUnit: String(a.monto), unidad: 'u' }));
    return [...filas, ...extra];
  }
  return [{ codigo: '', descripcion: `Mercadería según boleta del ${fechaCorta(b.fecha)}`, cantidad: '1', precioUnit: String(b.total), unidad: 'u' }];
});

/** Renglones de una factura para el papel: el del redondeo no se muestra (el total ya lo incluye). La factura guardada no cambia. */
export const itemsImpresos = (items = []) => (items || []).filter((i) => !/^redondeo$/i.test(String(i?.descripcion || '').trim()));
