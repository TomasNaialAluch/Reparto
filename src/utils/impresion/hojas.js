// Lo que se imprime con el asistente, también desde el celular: qué dice cada hoja A4 a partir de lo guardado. Sin pantalla ni
// base, para poder probarlo. Una hoja: { titulo, sub, partes: [{ titulo, columnas, filas, total }], pie: [[nombre, valor]] }.
import { GANANCIA_KG, totalesSemana } from '../balance';
import { itemsImpresos } from '../boletasVenta';
import { formatCurrency, parseCurrencyValue } from '../money';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dia = (f) => String(f || '').replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');
const plata = (v) => formatCurrency(typeof v === 'number' ? v : parseCurrencyValue(v));
const kilos = (v) => (Number(v) ? `${Number(v).toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg` : '');
const suma = (l, f) => (l || []).reduce((s, x) => s + (Number(f(x)) || 0), 0);
const parte = (titulo, columnas, filas, total) => (filas?.length ? [{ titulo, columnas, filas, total }] : []);

const SECCIONES = [['boletas', 'Boletas'], ['ventas', 'Ventas'], ['plataFavor', 'Saldo a favor'], ['efectivo', 'Efectivo'], ['cheques', 'Cheques'], ['transferencias', 'Transferencias'], ['deudas', 'Deudas']];
const PAGO = { paid: 'Pagó', partial: 'Pagó una parte', pending: 'A cobrar' };

export const HOJAS = {
  mi_reparto_imprimir: (l) => {
    const filas = l.clientes || l.clients || [];
    return {
      titulo: l.nombre || 'Lista de reparto', sub: dia(l.date),
      partes: parte('', ['Cliente', '#Monto', 'Estado'], filas.map((c) => [c.clientName, plata(Number(c.billAmount) || 0), PAGO[c.paymentStatus] || '']), plata(suma(filas, (c) => c.billAmount))),
    };
  },
  tabla_imprimir: (t) => ({ titulo: t.nombre, partes: parte('', t.columnas, (t.filas || []).map((f) => f.valores)) }),
  saldo_imprimir: (s) => ({
    titulo: `Saldo de ${s.clientName}`, sub: dia(s.date),
    partes: SECCIONES.flatMap(([k, nombre]) => parte(nombre, ['Detalle', '#Monto'], (s[k] || []).map((m) => [k === 'cheques' && m.id ? `Cheque ${m.id}` : dia(m.date) || nombre, plata(m.amount ?? m.monto)]), plata(suma(s[k], (m) => parseCurrencyValue(m.amount ?? m.monto))))),
    pie: [[Number(s.finalBalance) >= 0 ? 'Saldo a cobrar' : 'Saldo a pagar', plata(Math.abs(Number(s.finalBalance) || 0))]],
  }),
  transferencia_imprimir: (t) => ({
    titulo: `Transferencias de ${t.nombreCliente}`, sub: dia(t.fecha),
    partes: [['transferencias', 'Transferencias'], ['boletas', 'Boletas']].flatMap(([k, nombre]) => parte(nombre, ['Fecha', 'Detalle', '#Monto'], (t[k] || []).map((m) => [dia(m.fecha), m.descripcion || '', plata(m.monto)]), plata(suma(t[k], (m) => parseCurrencyValue(m.monto))))),
    pie: [['Diferencia', plata(Number(t.saldoFinal) || 0)]],
  }),
  cotizacion_imprimir: (l) => ({
    titulo: `Lista de ${l.proveedorNombre}`, sub: [l.nombrePrónelis, dia(l.fecha)].filter(Boolean).join(' · '),
    partes: parte('', ['Producto', '#Precio'], (l.productos || []).map((p) => [p.nombre, Number(p.precio) ? plata(Number(p.precio)) : ''])),
  }),
  semana_imprimir: (s) => ({
    titulo: 'Gestión semanal', sub: `Semana del ${dia(s.fechaInicio)}`,
    partes: [
      ...parte('Mercadería', ['Día', 'Proveedor', 'Corte', '#Kilos', '#Precio', '#Total'], (s.mercaderia || []).flatMap((e) => (e.cortes || []).map((c) => [e.dia, e.proveedor, c.corte, kilos(c.kg), plata(Number(c.precioKg) || 0), plata((Number(c.kg) || 0) * (Number(c.precioKg) || 0))])), plata(suma(s.mercaderia, (e) => suma(e.cortes, (c) => c.kg * c.precioKg)))),
      ...parte('Embutidos', ['Día', 'Embutido', '#Kilos'], (s.embutidos || []).flatMap((e) => (e.embutidos || []).map((x) => [e.dia, x.tipo, kilos(x.kg)]))),
      ...parte('Gastos', ['Día', 'Detalle', '#Monto'], (s.gastos || []).map((g) => [g.dia, g.descripcion, plata(Number(g.monto) || 0)]), plata(suma(s.gastos, (g) => g.monto))),
      ...parte('Empleados', ['Nombre', '#Sueldo', '#Adelantos', '#Falta pagar'], (s.empleados || []).map((e) => { const a = suma((s.adelantos || []).filter((x) => x.empleado === e.nombre), (x) => x.monto); return [e.nombre, plata(Number(e.sueldoSemanal) || 0), plata(a), plata((Number(e.sueldoSemanal) || 0) - a)]; })),
      ...parte('Cuentas de clientes', ['Cliente', '#A cobrar'], (s.clientesCuenta || []).map((c) => [c.nombre, plata(suma(c.boletas, (b) => b.monto))]), plata(suma(s.clientesCuenta, (c) => suma(c.boletas, (b) => b.monto)))),
      ...parte('Pagos a proveedores', ['Día', 'Proveedor', 'Cómo', '#Monto'], (s.pagosProveedores || []).map((p) => [p.dia, p.proveedor, p.metodoPago, plata(Number(p.monto) || 0)]), plata(suma(s.pagosProveedores, (p) => p.monto))),
    ],
  }),
  balance_imprimir: (s, { ganancia = GANANCIA_KG } = {}) => {
    const t = totalesSemana(s);
    const entra = t.inventarioMercaderia * ganancia.mercaderia + t.inventarioEmbutidos * ganancia.embutidos;
    return {
      titulo: 'Balance de la semana', sub: `Semana del ${dia(s.fechaInicio)}`,
      partes: [
        ...parte('Ganancia estimada', ['', '#Kilos', '#Por kilo', '#Total'], [['Mercadería', kilos(t.inventarioMercaderia), plata(ganancia.mercaderia), plata(t.inventarioMercaderia * ganancia.mercaderia)], ['Embutidos', kilos(t.inventarioEmbutidos), plata(ganancia.embutidos), plata(t.inventarioEmbutidos * ganancia.embutidos)]], plata(entra)),
        ...parte('Lo que sale', ['', '#Monto'], [['Gastos', plata(t.gastos)], ['Sueldos', plata(t.sueldos)]], plata(t.gastos + t.sueldos)),
      ],
      pie: [['Queda', plata(entra - t.gastos - t.sueldos)]],
    };
  },
  factura_imprimir: (f) => ({
    titulo: `${f.tipo} 0001-${String(f.numero || 0).padStart(8, '0')}${f.anulada ? ' (ANULADA)' : ''}`, sub: `${dia(f.fecha)} · ${f.clienteNombre}`, factura: true,
    partes: parte('', ['Cant.', 'Descripción', '#Precio', '#Total'], itemsImpresos(f.items).map((i) => [i.cantidad, i.descripcion, plata(Number(i.precioUnit) || 0), plata(Number(i.prTotal) || 0)])),
    pie: [['Subtotal', plata(Number(f.subtotal) || 0)], [`IVA (${f.ivaPct || 0}%)`, plata((Number(f.total) || 0) - (Number(f.subtotal) || 0))], ['Total', plata(Number(f.totalImpreso ?? f.total) || 0)]],
  }),
};

/** La hoja entera, en blanco y negro. Una columna que empieza con # es un número: va a la derecha. */
export const htmlHoja = ({ titulo, sub = '', partes = [], pie = [] }, { imagenPie = '' } = {}) => {
  const num = (c) => (String(c).startsWith('#') ? ' class="n"' : '');
  const tablas = partes.map((p) => `${p.titulo ? `<h2>${esc(p.titulo)}</h2>` : ''}<table><thead><tr>${p.columnas.map((c) => `<th${num(c)}>${esc(String(c).replace(/^#/, ''))}</th>`).join('')}</tr></thead><tbody>${
    p.filas.map((f) => `<tr>${p.columnas.map((c, i) => `<td${num(c)}>${esc(f[i])}</td>`).join('')}</tr>`).join('')}</tbody></table>${p.total ? `<p class="t">Total: <b>${esc(p.total)}</b></p>` : ''}`).join('');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
@page { size: A4 portrait; margin: 1.2cm; }
body { margin: 0; font: 11pt/1.35 Arial, sans-serif; color: #000; }
h1 { font-size: 17pt; margin: 0; } .s { margin: 2px 0 0; } header { border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 12px; }
h2 { font-size: 12.5pt; margin: 14px 0 5px; }
table { width: 100%; border-collapse: collapse; } tr { break-inside: avoid; } thead { display: table-header-group; }
th, td { border: 1px solid #000; padding: 4px 7px; text-align: left; font-size: 10.5pt; overflow-wrap: anywhere; } .n { text-align: right; white-space: nowrap; }
.t { text-align: right; margin: 4px 0 0; } .p { margin: 14px 0 0 auto; width: max-content; text-align: right; } .p div:last-child { border: 2px solid #000; padding: 8px 12px; margin-top: 6px; font-size: 14pt; font-weight: 700; }
img { display: block; width: 100%; max-width: 620px; margin: 28px auto 0; }
</style></head><body><header><h1>${esc(titulo)}</h1>${sub ? `<p class="s">${esc(sub)}</p>` : ''}</header>${tablas || '<p>No hay nada cargado.</p>'}${
  pie.length ? `<div class="p">${pie.map(([n, v]) => `<div>${esc(n)}: ${esc(v)}</div>`).join('')}</div>` : ''}${imagenPie ? `<img src="${esc(imagenPie)}" alt="">` : ''}</body></html>`;
};
