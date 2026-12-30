// Comprobante de venta NO fiscal de una boleta. Lógica pura: arma los datos y los reparte en hojas.
// Los diseños (imprimir / mail / WhatsApp) leen estos mismos datos.

import { esDeCuenta, rotuloAjuste } from './ajustesBoleta';

const dos = (n) => Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pesos = (n) => (Number(n) < 0 ? `- $ ${dos(-n)}` : `$ ${dos(n)}`);
export const kilos = (n) => dos(n);
const fechaCorta = (f) => { const [y, m, d] = String(f || '').slice(0, 10).split('-'); return d && m ? `${d}/${m}/${y}` : String(f || ''); };

/** Código corto y estable para citar la boleta, mientras no haya numeración propia (ej. "N° 9AB3K7"). */
export const numeroDeBoleta = (boleta) => String(boleta?.id || '').replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase() || '—';

/**
 * Datos del comprobante. `saldo` es opcional ({ anterior, actual }): si no hay un saldo confiable NO se muestra.
 * `direccionCliente` sale de la ficha, si la tiene.
 */
export const datosComprobante = (boleta, { saldo = null, direccionCliente = '' } = {}) => {
  const renglones = (boleta?.renglones || []).filter((r) => Number(r.kg) > 0);
  const filas = renglones.length
    ? renglones.map((r) => ({ producto: r.producto, kg: Number(r.kg), precioKg: Number(r.precioKg), importe: Number(r.subtotal ?? r.kg * r.precioKg) }))
    : [{ producto: 'Venta', kg: null, precioKg: null, importe: Number(boleta?.total) || 0 }]; // Mi Reparto guarda solo el monto
  if (renglones.length) {
    const aj = boleta?.ajustes || [];
    aj.filter((a) => !esDeCuenta(a)).forEach((a) => filas.push({ producto: rotuloAjuste(a), kg: null, precioKg: null, importe: Number(a.monto) || 0, ajuste: true, ...(a.tipo === 'redondeo' ? { redondeo: true } : {}) }));
    const cuenta = aj.filter(esDeCuenta);
    if (cuenta.length) {
      filas.push({ producto: 'Total de la venta', kg: null, precioKg: null, importe: Number(boleta?.total) || 0, ajuste: true });
      cuenta.forEach((a) => filas.push({ producto: rotuloAjuste(a), kg: null, precioKg: null, importe: Number(a.monto) || 0, ajuste: true }));
    }
  }
  const suma = filas.reduce((s, f) => s + f.importe, 0);
  return {
    cliente: boleta?.clienteNombre || '',
    direccionCliente,
    numero: numeroDeBoleta(boleta),
    fecha: fechaCorta(boleta?.fecha),
    total: Number.isFinite(Number(boleta?.aPagar)) && boleta?.aPagar !== null ? Number(boleta.aPagar) : (Number(boleta?.total) || suma), // un 0 a pagar es válido
    saldo: saldo && Number.isFinite(saldo.anterior) && Number.isFinite(saldo.actual) ? saldo : null,
    filas: filas.filter((f) => !f.redondeo), // el redondeo ya está en el total: al cliente no se le muestra como renglón
    anulada: Boolean(boleta?.anulada),
  };
};

/** Reparte los renglones en medias hojas: una sola si entran; si no, la primera con menos (lleva el total) y las demás más llenas. */
export const paginar = (filas, { unica = 14, primera = 11, siguientes = 15 } = {}) => {
  if (filas.length <= unica) return [filas];
  const hojas = [filas.slice(0, primera)];
  for (let i = primera; i < filas.length; i += siguientes) hojas.push(filas.slice(i, i + siguientes));
  return hojas;
};
