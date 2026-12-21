// Dibuja tickets (listas de líneas de ticketsPedidos.js) como una página para impresora térmica de 58 u 80 mm.
// Letra grande y negra, sin grises (el papel térmico no los imprime bien), y un corte entre ticket y ticket.

export const ANCHOS = { 58: { papel: 58, util: 48, letra: 12 }, 80: { papel: 80, util: 72, letra: 14 } };

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const linea = (l) => {
  switch (l.tipo) {
    case 'titulo': return `<div class="t">${esc(l.texto)}</div>`;
    case 'grande': return `<div class="g">${esc(l.texto)}</div>`;
    case 'chico': return `<div class="c">${esc(l.texto)}</div>`;
    case 'item': return `<div class="i"><span class="cj"></span><span>${esc(l.texto)}</span></div>`;
    case 'fila': return `<div class="f${l.fuerte ? ' fu' : ''}"><span>${esc(l.texto)}${l.sub ? `<small>${esc(l.sub)}</small>` : ''}</span><b>${esc(l.der)}</b></div>`;
    case 'linea': return '<hr>';
    case 'firma': return `<div class="fi">${esc(l.texto)}: <span></span></div>`;
    default: return `<div>${esc(l.texto)}</div>`;
  }
};

/** Página completa lista para imprimir: un ticket por elemento de `tickets`, separados por corte de página. */
export const htmlDeTickets = (tickets, { ancho = 58, titulo = 'Tickets' } = {}) => {
  const a = ANCHOS[ancho] || ANCHOS[58];
  const cuerpo = tickets.map((t) => `<section class="tk"><div class="marca">FRIGORÍFICO LA TRINIDAD</div>${t.map(linea).join('')}<div class="corte"></div></section>`).join('');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
@page { size: ${a.papel}mm auto; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { width: ${a.papel}mm; font-family: "Consolas", "Courier New", monospace; font-size: ${a.letra}px; line-height: 1.3; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tk { width: ${a.util}mm; margin: 0 auto; padding: 3mm 0 4mm; page-break-after: always; break-after: page; }
.tk:last-child { page-break-after: auto; break-after: auto; }
.marca { text-align: center; font-weight: 700; font-size: .85em; letter-spacing: .05em; }
.t { text-align: center; font-weight: 900; font-size: 1.25em; margin: 1mm 0; border: 2px solid #000; padding: 1mm 0; }
.g { font-weight: 900; font-size: 1.6em; line-height: 1.15; word-break: break-word; margin: 1mm 0; }
.c { font-size: .85em; word-break: break-word; }
.i { display: flex; gap: 2mm; align-items: flex-start; font-weight: 700; font-size: 1.15em; margin: 1.5mm 0; word-break: break-word; }
.cj { flex: none; width: 4mm; height: 4mm; border: 2px solid #000; margin-top: .6mm; }
.f { display: flex; justify-content: space-between; gap: 2mm; margin: .8mm 0; }
.f span { word-break: break-word; } .f small { display: block; font-size: .8em; }
.f b { white-space: nowrap; }
.fu { font-weight: 900; font-size: 1.1em; }
hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
.fi { margin: 4mm 0 1mm; display: flex; gap: 2mm; } .fi span { flex: 1; border-bottom: 1px solid #000; }
.corte { margin-top: 3mm; border-top: 1px dashed #000; }
@media screen { body { margin: 10px auto; background: #eee; } .tk { background: #fff; margin-bottom: 8px; padding: 3mm; width: ${a.papel}mm; } }
</style></head><body>${cuerpo}</body></html>`;
};
