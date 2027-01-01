// El comprobante no fiscal para IMPRIMIR: media hoja A4 (210 x 148,5 mm) arriba de una hoja A4 vertical; si hay más de una, van dos por hoja, blanco y negro, sin dorados ni degradés.
// Devuelve una página HTML lista para mandar a la impresora (ver imprimir.js). Es texto puro: se prueba sin navegador.
import { DATOS_LA_TRINIDAD } from '../../config/datosLaTrinidad';
import { kilos, paginar, pesos } from '../comprobanteNoFiscal';
import { LETRA_TOTAL, tamanoTotal } from './letraTotal';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const cajaTotal = (d) => `
  <div class="total">
    <div class="total-rotulo">TOTAL A PAGAR</div>
    <div class="total-monto" style="font-size:${tamanoTotal(pesos(d.total), 22, 160)}pt">${esc(pesos(d.total))}</div>
    ${d.saldo ? `<div class="total-saldo">Saldo anterior ${esc(pesos(d.saldo.anterior))} · actual ${esc(pesos(d.saldo.actual))}</div>` : ''}
  </div>`;

const pie = () => `
  <div class="pie">
    <div><div>No válido como factura</div><div>Gracias por elegirnos</div></div>
    <div class="pie-wa">Pedidos por WhatsApp <b>${esc(DATOS_LA_TRINIDAD.whatsappPedidos)}</b></div>
  </div>`;

const tabla = (filas) => `
  <table${filas.length > 12 ? ' class="densa"' : ''}>
    <thead><tr><th>DETALLE</th><th class="der">KILOS</th><th class="der">PRECIO POR KG</th><th class="der">IMPORTE</th></tr></thead>
    <tbody>${filas.map((f) => `<tr><td>${esc(f.producto)}</td><td class="der">${f.kg != null ? esc(kilos(f.kg)) : ''}</td><td class="der">${f.precioKg != null ? esc(pesos(f.precioKg)) : ''}</td><td class="der imp">${esc(pesos(f.importe))}</td></tr>`).join('')}</tbody>
  </table>`;

const hoja = (d, filas, n, de, { logo }) => {
  const primera = n === 1;
  const ultima = n === de;
  const cab = primera ? `
    <div class="cab">
      <img class="logo" src="${esc(logo)}" alt="Frigorífico La Trinidad">
      <div class="cli"><div class="cli-nombre">${esc(d.cliente)}</div>
        ${d.direccionCliente ? `<div class="chico">${esc(d.direccionCliente)}</div>` : ''}
        <div class="chico">N° ${esc(d.numero)} · ${esc(d.fecha)}${de > 1 ? ` · Hoja ${n} de ${de}` : ''}${d.anulada ? ' · ANULADA' : ''}</div></div>
      ${cajaTotal(d)}
    </div>` : `
    <div class="cab cab--chica">
      <img class="logo logo--chico" src="${esc(logo)}" alt="Frigorífico La Trinidad">
      <div class="cli-nombre cli-nombre--chico">${esc(d.cliente)}</div>
      <div class="chico der">N° ${esc(d.numero)} · Hoja ${n} de ${de}</div>
    </div>`;
  return `
  <section class="hoja">
    ${cab}
    ${tabla(filas)}
    ${!ultima ? `<div class="sigue">Continúa en la hoja ${n + 1} de ${de} →</div>` : ''}
    ${!primera && ultima ? `<div class="total-final">${cajaTotal(d)}</div>` : ''}
    ${pie()}
  </section>`;
};

/**
 * `d`: los datos de un comprobante, o una lista de ellos (todas las boletas de un reparto en un solo trabajo de impresión:
 * cada comprobante empieza en una media hoja nueva y van dos por hoja).
 * `opciones`: { logo: url del logo (blanco, se pasa a negro), fuentesCss: @font-face ya armados }.
 */
export const htmlComprobanteImpreso = (d, { logo = '', fuentesCss = '' } = {}) => {
  const lista = Array.isArray(d) ? d : [d];
  const hojas = lista.flatMap((x) => { const hs = paginar(x.filas, { siguientes: 12 }); return hs.map((filas, i) => hoja(x, filas, i + 1, hs.length, { logo })); });
  const titulo = lista.length > 1 ? `Comprobantes (${lista.length})` : `Comprobante ${esc(lista[0].cliente)} ${esc(lista[0].fecha)}`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${titulo}</title>
<style>
${fuentesCss}
@page { size: A4 portrait; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: Inter, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.hoja { position: relative; width: 210mm; height: 148.5mm; padding: 9mm 14mm 0; overflow: hidden; border-bottom: .3mm dashed #000; }
.hoja:nth-child(2n) { page-break-after: always; break-after: page; }
.hoja:last-child { page-break-after: auto; break-after: auto; }
.cab { display: grid; grid-template-columns: 38mm 1fr auto; gap: 6mm; align-items: center; padding-bottom: 4mm; border-bottom: .3mm solid #000; }
.cab--chica { grid-template-columns: 22mm 1fr auto; padding-bottom: 2.5mm; }
.logo { width: 38mm; filter: brightness(0); }
.logo--chico { width: 22mm; }
.cli-nombre { font-family: 'Playfair Display', Georgia, serif; font-weight: 700; font-size: 17pt; line-height: 1.1; }
.cli-nombre--chico { font-size: 12pt; }
.chico { font-size: 8pt; margin-top: 1mm; }
.total { border: .5mm solid #000; border-radius: 2mm; padding: 2.5mm 4mm; text-align: right; box-shadow: 1mm 1mm 0 #000; min-width: 62mm; }
.total-rotulo { font-family: Oswald, Arial, sans-serif; font-weight: 500; font-size: 6.5pt; letter-spacing: .3em; }
.total-monto { ${LETRA_TOTAL}; line-height: 1.15; white-space: nowrap; }
.total-saldo { font-size: 6.5pt; }
table { width: 100%; border-collapse: collapse; margin-top: 3mm; }
th { font-family: Oswald, Arial, sans-serif; font-weight: 500; font-size: 6.5pt; letter-spacing: .15em; text-align: left; padding: 1.2mm 0; border-bottom: .3mm solid #000; }
td { font-size: 9pt; padding: 1.1mm 0; border-bottom: .15mm solid #000; }
.der { text-align: right; }
.imp { font-weight: 700; }
.densa td { padding: .6mm 0; }
.sigue { text-align: right; font-size: 8pt; font-weight: 700; margin-top: 2mm; }
.total-final { position: absolute; right: 14mm; bottom: 15mm; }
.pie { position: absolute; left: 14mm; right: 14mm; bottom: 4mm; display: flex; justify-content: space-between; align-items: center; gap: 6mm; border-top: .3mm solid #000; padding-top: 1.5mm; font-size: 6.5pt; }
.pie-wa { font-size: 10pt; font-weight: 500; line-height: 1; white-space: nowrap; }
.pie-wa b { font-size: 17pt; margin-left: 2mm; }
</style></head><body>
${hojas.join('\n')}
</body></html>`;
};
