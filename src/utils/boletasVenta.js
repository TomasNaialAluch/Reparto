// Boleta de VENTA: lo que La Trinidad le lleva a un cliente (no confundir con la boleta de INGRESO,
// que es lo que un proveedor le entrega a La Trinidad y nunca se factura).
//
// Una sola boleta por venta. Hay dos orígenes:
//  - 'reparto': viene de Mi Reparto (solo cliente y monto). Su id es fijo (`reparto_{repartoId}_{itemId}`),
//    así que no se puede crear dos veces ni facturar dos veces.
//  - 'facturacion': se crea en Facturación con renglones en kg y precio por kg de la ficha.
// Cuando se factura, la boleta guarda `factura: { id, numero, tipo }`. Si la factura se anula, `factura` vuelve a null.
import { totalizar } from './datosFiscales.js';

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
      if (existentes.has(id)) return;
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

/** Por qué NO se puede facturar esta boleta (texto simple), o '' si se puede. */
export const motivoNoFacturable = (b) => {
  if (!b) return 'No hay boleta.';
  if (estaFacturada(b)) return `Ya tiene la factura ${b.factura.numero ?? ''}`.trim();
  if (!(Number(b.total) > 0)) return 'La boleta no tiene monto.';
  return '';
};

/** Datos de una boleta nueva creada en Facturación (renglones en kg). */
export const nuevaBoleta = ({ cliente, fecha, renglones }) => {
  const { renglones: r, total } = totalizar(renglones.filter((x) => Number(x.kg) > 0 && Number(x.precioKg) > 0));
  return {
    origen: 'facturacion', clienteId: cliente.id, clienteNombre: cliente.nombre,
    fecha, renglones: r, total, factura: null,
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
export const itemsParaFactura = (boletas = []) => boletas.flatMap((b) => {
  if ((b.renglones || []).length) {
    return b.renglones.map((r) => ({
      codigo: '', descripcion: r.producto, cantidad: String(r.kg), precioUnit: String(r.precioKg), unidad: 'kg',
    }));
  }
  return [{ codigo: '', descripcion: `Mercadería según boleta del ${fechaCorta(b.fecha)}`, cantidad: '1', precioUnit: String(b.total), unidad: 'u' }];
});
