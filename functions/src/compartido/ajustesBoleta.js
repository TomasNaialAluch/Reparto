// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Ajustes de una boleta. Lógica pura (sin pantalla). Hay DOS clases:
//  - de la VENTA (descuento, aumento, redondeo): cambian el precio de lo vendido → `boleta.total`. Se pueden dejar afuera al facturar.
//  - de la CUENTA (saldo a favor, saldo anterior): solo cambian lo que el cliente paga hoy → `boleta.aPagar`.
//    NO tocan `total` (así la cuenta del cliente no los cuenta dos veces) y NUNCA van a la factura.
// En armado: ajuste = { id, tipo: 'descuento'|'saldo'|'aumento', motivo, modo: 'pesos'|'porcentaje', valor: texto }
//            redondeo = null | { modo: 'multiplo'|'total', valor: texto } ('multiplo' redondea siempre para arriba)
// Guardado en la boleta: ajustes = [{ tipo, motivo, monto }] con monto CON signo (descuento y saldo restan, aumento suma);
// el redondeo va al final como { tipo: 'redondeo', motivo: 'Redondeo', monto }. `subtotal` es la suma de los renglones.
import { leerPrecio } from './datosFiscales.js';

export const TIPOS_AJUSTE = {
  descuento: { rotulo: 'Descuento', signo: -1 },
  saldo: { rotulo: 'Saldo a favor', signo: -1, cuenta: true },
  saldoAnterior: { rotulo: 'Saldo anterior', signo: 1, cuenta: true },
  aumento: { rotulo: 'Aumento', signo: 1 },
  redondeo: { rotulo: 'Redondeo', signo: 1 },
};
const c2 = (n) => Math.round(n * 100) / 100;

export const esDeCuenta = (a) => Boolean(TIPOS_AJUSTE[a?.tipo]?.cuenta);

export const rotuloAjuste = (a) => {
  const base = TIPOS_AJUSTE[a?.tipo]?.rotulo || 'Ajuste';
  const motivo = String(a?.motivo || '').trim();
  return motivo && motivo.toLowerCase() !== base.toLowerCase() ? `${base}: ${motivo}` : base;
};

export const ajusteNuevo = (tipo = 'descuento') => ({ id: `${Date.now()}${Math.random().toString(36).slice(2, 6)}`, tipo, motivo: '', modo: 'pesos', valor: '' });

/** Suma de ajustes guardados (con signo). */
export const sumaAjustes = (ajustes = []) => c2(ajustes.reduce((a, x) => a + (Number(x.monto) || 0), 0));
/** Solo los que cambian el precio de la venta. */
export const sumaVenta = (ajustes = []) => sumaAjustes(ajustes.filter((a) => !esDeCuenta(a)));
/** Solo los de la cuenta (saldo a favor / anterior). */
export const sumaCuenta = (ajustes = []) => sumaAjustes(ajustes.filter(esDeCuenta));

/**
 * Aplica ajustes y redondeo a un subtotal. Devuelve { subtotal, items (con signo, incluye el redondeo si no es 0), total, problema }.
 */
export const aplicarAjustes = (subtotal, ajustes = [], redondeo = null) => {
  const items = [];
  ajustes.forEach((a) => {
    const v = leerPrecio(a.valor) || 0;
    if (!(v > 0)) return;
    const base = a.modo === 'porcentaje' ? subtotal * v / 100 : v;
    const monto = c2(base) * (TIPOS_AJUSTE[a.tipo]?.signo || 1);
    if (monto) items.push({ tipo: a.tipo, motivo: String(a.motivo || '').trim(), monto });
  });
  let total = c2(subtotal + sumaVenta(items));
  const r = leerPrecio(redondeo?.valor) || 0;
  if (redondeo && r > 0 && (redondeo.modo === 'total' || total > 0)) {
    // Siempre para arriba. En centavos enteros, para que un total justo no salte al siguiente por los decimales.
    const objetivo = redondeo.modo === 'total' ? r : Math.ceil(Math.round(total * 100) / Math.round(r * 100)) * r;
    const dif = c2(objetivo - total);
    if (dif) { items.push({ tipo: 'redondeo', motivo: 'Redondeo', monto: dif }); total = c2(total + dif); }
  }
  const aPagar = c2(total + sumaCuenta(items));
  const problema = total < 0 ? 'Los descuentos superan el total de la venta.' : aPagar < 0 ? 'El saldo a favor es mayor que lo que hay para pagar.' : '';
  return { subtotal: c2(subtotal), items, total, aPagar, problema };
};

/** Ajustes guardados de una boleta → estado de armado para volver a editarla. */
export const ajustesDeBoleta = (boleta) => {
  const guardados = Array.isArray(boleta?.ajustes) ? boleta.ajustes : [];
  const ajustes = guardados.filter((a) => a.tipo !== 'redondeo').map((a) => ({
    id: `${a.tipo}${Math.random().toString(36).slice(2, 6)}`, tipo: a.tipo, motivo: a.motivo || '', modo: 'pesos',
    valor: String(Math.abs(Number(a.monto) || 0)).replace('.', ','),
  }));
  const redondeo = guardados.some((a) => a.tipo === 'redondeo') ? { modo: 'total', valor: String(boleta.total).replace('.', ',') } : null;
  return { ajustes, redondeo };
};
