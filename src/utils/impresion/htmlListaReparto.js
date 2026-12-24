// La lista del reparto para IMPRIMIR (A4, blanco y negro): una fila por cliente con el monto y espacio para tildar el cobro.
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pesos = (n) => `$ ${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

/** `lista`: { titulo, fecha (texto), clientes: [{ clientName, address, billAmount }] }. */
export const htmlListaReparto = ({ titulo = 'Reparto', fecha = '', clientes = [] }) => {
  const total = clientes.reduce((s, c) => s + (Number(c.billAmount) || 0), 0);
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
<style>
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #000; font-family: Inter, Arial, sans-serif; font-size: 11pt; }
h1 { margin: 0; font-size: 18pt; } .sub { margin: 1mm 0 5mm; font-size: 10pt; }
table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-size: 8pt; letter-spacing: .1em; border-bottom: .4mm solid #000; padding: 1.5mm 1mm; }
td { padding: 2.6mm 1mm; border-bottom: .2mm solid #000; vertical-align: top; }
tr { page-break-inside: avoid; }
.der { text-align: right; white-space: nowrap; } .chico { font-size: 8.5pt; }
.caja { width: 7mm; height: 7mm; border: .4mm solid #000; display: inline-block; }
.total { margin-top: 5mm; text-align: right; font-size: 13pt; font-weight: 700; }
</style></head><body>
<h1>${esc(titulo)}</h1><div class="sub">${esc(fecha)} · ${clientes.length} ${clientes.length === 1 ? 'cliente' : 'clientes'}</div>
<table><thead><tr><th>N°</th><th>CLIENTE</th><th class="der">MONTO</th><th>PAGÓ</th><th>OBSERVACIONES</th></tr></thead><tbody>
${clientes.map((c, i) => `<tr><td>${i + 1}</td><td><b>${esc(c.clientName)}</b>${c.address ? `<div class="chico">${esc(c.address)}</div>` : ''}</td><td class="der">${esc(pesos(c.billAmount))}</td><td><span class="caja"></span></td><td></td></tr>`).join('\n')}
</tbody></table>
<div class="total">Total a cobrar: ${esc(pesos(total))}</div>
</body></html>`;
};
