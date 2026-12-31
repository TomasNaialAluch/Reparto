// Los comprobantes no fiscales A COLOR (diseño "línea C", tarjeta 3D): WhatsApp (imagen vertical 9:16), mail (media hoja A4
// horizontal) y la versión digital animada que se abre con un link. Texto puro: se prueba sin navegador.
// Las medidas de WhatsApp y de mail son las del diseño aprobado; los datos salen siempre de `datosComprobante`.
import { DATOS_LA_TRINIDAD } from '../../config/datosLaTrinidad';
import { kilos, paginar, pesos } from '../comprobanteNoFiscal';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
/** Tamaño de letra del total: el base si entra, y más chico si el monto es largo (ej. $ 1.210.500,00) para que no se salga de la tarjeta. `cabe` = cuántos caracteres entran al tamaño base. */
/** Total de la tarjeta de WhatsApp: ocupa como mucho 740 de los 832 px útiles, para dejar a la derecha un margen parecido al de la izquierda. */
const tamAncho = (texto, base) => Math.floor(Math.min(base, 740 / (0.54 * Math.max(String(texto).length, 1))));
const tamTotal = (texto, base, cabe) => Math.floor(base * Math.min(1, cabe / Math.max(String(texto).length, 1)));
const NAVY = '#0d1b26';
const GOLD = '#d4a843';
const GRAD = 'linear-gradient(90deg,#8a6a22,#e9cf84,#b8902f,#f3e2a8,#8a6a22)';

export const MEDIDAS = {
  whatsapp: { ancho: 1080, alto: 1920 },
  mail: { ancho: 794, alto: 561 },
  digital: { ancho: 390, alto: 780 },
};

const D = DATOS_LA_TRINIDAD;
const detalleKg = (f) => (f.kg != null ? `${kilos(f.kg)} kg × ${pesos(f.precioKg)}` : '');
const saldoTxt = (d, corto = false) => (d.saldo ? `Saldo anterior ${pesos(d.saldo.anterior)} · ${corto ? 'actual' : 'Saldo actual'} ${pesos(d.saldo.actual)}` : '');
const base = (fuentesCss, css, cuerpo, titulo = 'Comprobante') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title><style>
${fuentesCss || ''}
*{box-sizing:border-box;margin:0}
.v,.tot,.total-monto{font-variant-numeric:lining-nums!important}
html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
${css}</style></head><body>${cuerpo}</body></html>`;

/* ───────────── WhatsApp: imagen vertical 1080 x 1920 ───────────── */

const CSS_WA = `
body{width:1080px;height:1920px;overflow:hidden;background:#f4efe4;color:${NAVY};font-family:Inter,Arial,sans-serif;position:relative}
.bar{height:14px;background:${GRAD}}
.hd{display:flex;justify-content:space-between;align-items:center;padding:40px 80px 0}
.lg{background:${NAVY};border-radius:20px;padding:22px 30px;box-shadow:0 14px 24px -10px rgba(13,27,38,.5)}.lg img{width:270px;display:block}
.hd .r2{text-align:right;font-size:30px;color:#5b6670;line-height:1.6}.hd b{font:600 32px Oswald;letter-spacing:6px;color:${NAVY}}
.stack{position:relative;margin:56px 60px 0}
.stack:before,.stack:after{content:"";position:absolute;left:0;right:0;border-radius:44px}
.stack:before{top:34px;bottom:-34px;margin:0 50px;background:#9db0bf;opacity:.6}
.stack:after{top:18px;bottom:-18px;margin:0 26px;background:#4a6578;opacity:.85}
.card{position:relative;z-index:2;border-radius:44px;overflow:hidden;padding:56px 64px 60px;color:#fff;background:linear-gradient(160deg,#233d51 0%,#14283a 55%,#0b1722 100%);
 box-shadow:0 3px 0 rgba(255,255,255,.35) inset,0 -8px 16px rgba(0,0,0,.35) inset,0 50px 50px -25px rgba(13,27,38,.65)}
.card:before{content:"";position:absolute;left:0;right:0;top:0;height:46%;background:linear-gradient(rgba(255,255,255,.16),rgba(255,255,255,.02))}
.card .wm{position:absolute;right:-30px;bottom:-40px;width:420px;opacity:.14}
.card>*:not(.wm){position:relative}
.card small{font:500 30px Oswald;letter-spacing:10px;color:${GOLD}}
.card h2{font:700 50px 'Playfair Display';margin-top:20px;color:#e9e3d3;overflow-wrap:anywhere}
.card .v{display:block;font:800 150px/1.1 'Playfair Display';color:${GOLD};margin-top:12px;text-shadow:0 6px 14px rgba(0,0,0,.5)}
.card p{font-size:32px;color:#9fb0bc;margin-top:12px}
.panel{margin:62px 60px 0;background:#fff;border-radius:36px;padding:38px 44px 14px;box-shadow:0 22px 44px -18px rgba(13,27,38,.4)}
.panel h3{font:600 28px Oswald;letter-spacing:8px;color:#7a6a45;margin-bottom:6px}
.r{display:flex;justify-content:space-between;gap:24px;padding:13px 0;border-bottom:2px solid #ece6d6}.r:last-child{border:0}
.n{font:600 42px Inter}.n small{display:block;font:400 30px Inter;color:#5b6670;margin-top:4px}.i{font:600 42px Inter;white-space:nowrap}
.panel.cp .r{padding:8px 0}.panel.cp .n{font-size:34px}.panel.cp .n small{font-size:25px;margin-top:2px}.panel.cp .i{font-size:34px}
.panel.cp2 .r{padding:5px 0}.panel.cp2 .n{font-size:30px}.panel.cp2 .n small{font-size:23px;margin-top:0}.panel.cp2 .i{font-size:30px}
.mini{display:flex;justify-content:space-between;align-items:center;padding:36px 80px 0}.mini .lg{padding:14px 20px;border-radius:14px}.mini .lg img{width:150px}
.mini b{font:700 38px 'Playfair Display'}.mini span{font-size:28px;color:#5b6670}
.tot2{margin:36px 60px 0;border-radius:30px;padding:30px 44px;color:#fff;background:linear-gradient(160deg,#233d51,#14283a 55%,#0b1722);box-shadow:0 30px 36px -22px rgba(13,27,38,.65)}
.tot2 small{font:500 26px Oswald;letter-spacing:9px;color:${GOLD}}.tot2 .v{display:block;font:800 100px/1.1 'Playfair Display';color:${GOLD}}.tot2 p{font-size:28px;color:#9fb0bc}
.ft{position:absolute;bottom:0;left:0;right:0;padding:0 80px 40px;font-size:27px;color:#5b6670}.ft .c{display:flex;justify-content:space-between;align-items:center;border-top:2px solid #d9d1bd;padding-top:22px;line-height:1.5}.ft .c span{font:500 30px Inter}.ft .c b{font:700 54px/1.15 Inter;color:${NAVY};white-space:nowrap}
.ft .l2{display:flex;justify-content:space-between;margin-top:14px;font-size:25px}.ft .l2 b{color:${NAVY}}
.ap .hd{padding-top:24px}.ap .stack{margin-top:36px}.ap .card{padding:34px 64px 36px}.ap .panel{margin-top:50px;padding-top:24px}
.sigue{margin:22px 80px 0;text-align:right;font:700 30px Inter;color:#8f6b1c}
`;

const filasWa = (filas) => filas.map((f) => `<div class="r"><div class="n">${esc(f.producto)}${detalleKg(f) ? `<small>${esc(detalleKg(f))}</small>` : ''}</div><div class="i">${esc(pesos(f.importe))}</div></div>`).join('');
const pieWa = () => `<div class="ft"><div class="c"><span>Pedidos por WhatsApp</span><b>${esc(D.whatsappPedidos)}</b></div><div class="l2"><span>No válido como factura</span><b>Gracias por elegirnos</b></div></div>`;
const claseDensidad = (n) => (n > 8 ? ' cp2' : n > 6 ? ' cp' : '');

/** Devuelve una lista de imágenes (casi siempre una sola; con muchos renglones, varias que se mandan en orden). */
export const htmlComprobanteWhatsapp = (d, { logo, fuentesCss = '' }) => {
  const hojas = paginar(d.filas, { unica: 12, primera: 8, siguientes: 15 });
  const de = hojas.length;
  return hojas.map((filas, i) => {
    const n = i + 1;
    const ultima = n === de;
    const pgtxt = de > 1 ? ` · Imagen ${n} de ${de}` : '';
    const cab = n === 1
      ? `<div class="bar"></div><div class="hd"><div class="lg"><img alt="" src="${esc(logo)}"></div><div class="r2"><b>COMPROBANTE DE VENTA</b><br>N° ${esc(d.numero)}<br>${esc(d.fecha)}${esc(pgtxt)}</div></div>
<div class="stack"><div class="card"><img class="wm" alt="" src="${esc(logo)}"><small>TOTAL A PAGAR</small><h2>${esc(d.cliente)}</h2><span class="v" style="white-space:nowrap;font-size:${tamAncho(pesos(d.total), 150)}px">${esc(pesos(d.total))}</span>${d.saldo ? `<p>${esc(saldoTxt(d))}</p>` : ''}</div></div>`
      : `<div class="bar"></div><div class="mini"><div style="display:flex;gap:24px;align-items:center"><div class="lg"><img alt="" src="${esc(logo)}"></div><b>${esc(d.cliente)}</b></div><span>N° ${esc(d.numero)}${esc(pgtxt)}</span></div>`;
    const cierre = ultima && n > 1 ? `<div class="tot2"><small>TOTAL A PAGAR</small><span class="v" style="white-space:nowrap;font-size:${tamAncho(pesos(d.total), 100)}px">${esc(pesos(d.total))}</span>${d.saldo ? `<p>${esc(saldoTxt(d))}</p>` : ''}</div>` : '';
    const sigue = !ultima ? `<div class="sigue">Sigue en la imagen ${n + 1} de ${de} →</div>` : '';
    // Con 11 o 12 renglones en una sola imagen se achican los espacios de arriba, para que el detalle no tape el WhatsApp del pie.
    const cuerpo = `<div${n === 1 && filas.length > 10 ? ' class="ap"' : ''}>${cab}<div class="panel${claseDensidad(filas.length)}"><h3>DETALLE</h3>${filasWa(filas)}</div>${sigue}${cierre}</div>${pieWa()}`;
    return base(fuentesCss, CSS_WA, cuerpo, `Comprobante ${d.cliente}`);
  });
};

/* ───────────── Mail: media hoja A4 horizontal, a color ───────────── */

const CSS_MAIL = `
body{width:794px;font-family:Inter,Arial,sans-serif;color:${NAVY};background:#d9dde2}
.sheet{width:794px;height:561px;background:#f4efe4;position:relative;overflow:hidden}
.bar{height:5px;background:${GRAD}}
.lg{background:${NAVY};border-radius:10px;padding:7px 12px;box-shadow:0 8px 14px -6px rgba(13,27,38,.5);align-self:flex-start}.lg img{display:block}
.stack{position:relative;min-width:262px}
.stack:before,.stack:after{content:"";position:absolute;left:0;right:0;border-radius:16px}
.stack:before{top:12px;bottom:-12px;margin:0 22px;background:#9db0bf;opacity:.6}.stack:after{top:6px;bottom:-6px;margin:0 11px;background:#4a6578;opacity:.85}
.card{position:relative;z-index:2;border-radius:16px;overflow:hidden;padding:10px 16px 11px;color:#fff;background:linear-gradient(160deg,#233d51,#14283a 55%,#0b1722);box-shadow:0 2px 0 rgba(255,255,255,.35) inset,0 -4px 8px rgba(0,0,0,.35) inset,0 18px 18px -12px rgba(13,27,38,.65)}
.card:before{content:"";position:absolute;left:0;right:0;top:0;height:46%;background:linear-gradient(rgba(255,255,255,.16),rgba(255,255,255,.02))}
.card .wm{position:absolute;right:-8px;bottom:-12px;width:110px;opacity:.14}.card>*:not(.wm){position:relative}
.card small{font:500 9.5px Oswald;letter-spacing:.3em;color:${GOLD}}.card .v{display:block;font:800 31px/1.15 'Playfair Display';color:${GOLD};text-shadow:0 3px 6px rgba(0,0,0,.5)}.card p{font-size:10px;color:#9fb0bc;margin-top:1px}
table.t{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
table.t th{font:600 9.5px Inter;letter-spacing:.12em;color:#7a6a45;text-transform:uppercase;text-align:right;padding:5px 0;border-bottom:1.5px solid ${NAVY}}
table.t th:first-child,table.t td:first-child{text-align:left}
table.t td{text-align:right;border-bottom:1px solid #d9cfb2;font-size:13px}
table.t td.im{font-weight:600}
.ft{position:absolute;left:30px;right:30px;bottom:8px;font-size:10px;color:#5b6670}.ft .c{border-top:1.5px solid #d9cfb2;padding-top:5px;display:flex;justify-content:flex-end;align-items:center;gap:10px;font-size:14px}.ft b{color:${NAVY}}.ft .c b{font-size:24px;line-height:1.15;white-space:nowrap}.ft .l{display:flex;justify-content:space-between;margin-top:3px}
.corte{position:absolute;left:0;right:0;bottom:0;border-bottom:2px dashed #b7ab8c}
`;

const filasMail = (filas, alto) => filas.map((f) => `<tr style="height:${alto}px"><td>${esc(f.producto)}</td><td>${f.kg != null ? esc(kilos(f.kg)) : ''}</td><td>${f.precioKg != null ? esc(pesos(f.precioKg)) : ''}</td><td class="im">${esc(pesos(f.importe))}</td></tr>`).join('');
const tarjetaMail = (d, logo) => `<div class="stack"><div class="card"><img class="wm" alt="" src="${esc(logo)}"><small>TOTAL A PAGAR</small><span class="v">${esc(pesos(d.total))}</span>${d.saldo ? `<p>${esc(saldoTxt(d, true))}</p>` : ''}</div></div>`;

export const htmlComprobanteMail = (d, { logo, fuentesCss = '' }) => {
  const hojas = paginar(d.filas, { unica: 13, primera: 13, siguientes: 15 });
  const de = hojas.length;
  const cuerpo = hojas.map((filas, i) => {
    const n = i + 1;
    const ultima = n === de;
    const pgtxt = de > 1 ? ` · Hoja ${n} de ${de}` : '';
    const cab = n === 1
      ? `<div style="display:flex;gap:18px;align-items:center;padding:14px 30px 12px"><div class="lg"><img alt="" src="${esc(logo)}" style="height:58px"></div>
<div style="flex:1"><div style="font:500 10px Oswald;letter-spacing:.3em;color:#7a6a45">COMPROBANTE DE VENTA</div><div style="font:700 20px 'Playfair Display';margin-top:3px">${esc(d.cliente)}</div><div style="font-size:11px;color:#5b6670;margin-top:2px">${d.direccionCliente ? `${esc(d.direccionCliente)}<br>` : ''}N° ${esc(d.numero)} · ${esc(d.fecha)}${esc(pgtxt)}</div></div>${tarjetaMail(d, logo)}</div>`
      : `<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 30px"><div style="display:flex;gap:12px;align-items:center"><div class="lg" style="padding:4px 8px;border-radius:7px;align-self:center"><img alt="" src="${esc(logo)}" style="height:28px"></div><b style="font:700 14px 'Playfair Display'">${esc(d.cliente)}</b></div><div style="font-size:11px;color:#5b6670">N° ${esc(d.numero)}${esc(pgtxt)}</div></div>`;
    const sigue = !ultima ? `<div style="text-align:right;font-size:11px;font-weight:700;color:#8f6b1c;padding:6px 0">Continúa en la hoja ${n + 1} de ${de} →</div>` : '';
    const tabla = `<div style="padding:0 30px"><table class="t"><tr><th>Detalle</th><th>Kilos</th><th>Precio por kg</th><th>Importe</th></tr>${filasMail(filas, filas.length > 10 ? 19 : 22)}</table>${sigue}</div>`;
    const total = ultima && n > 1 ? `<div style="position:absolute;right:36px;bottom:70px">${tarjetaMail(d, logo)}</div>` : '';
    const pie = `<div class="ft"><div class="c"><span>Pedidos por WhatsApp</span><b>${esc(D.whatsappPedidos)}</b></div><div class="l"><span>No válido como factura</span><b>Gracias por elegirnos</b></div></div>`;
    return `<div class="sheet"><div class="bar"></div>${cab}${tabla}${total}${pie}<div class="corte"></div></div>`;
  }).join('');
  return base(fuentesCss, CSS_MAIL, cuerpo, `Comprobante ${d.cliente}`);
};

/* ───────────── Digital: la página animada que abre el cliente ───────────── */

const CSS_DIGITAL = `
:root{--navy:${NAVY};--gold:${GOLD};--crema:#f4efe4;--gris:#5b6670}
html,body{background:var(--crema);color:var(--navy);font-family:Inter,system-ui,sans-serif}
body{min-height:100vh;display:flex;justify-content:center}
.comp{position:relative;width:100%;max-width:480px;min-height:100vh;padding-bottom:40px;overflow-x:hidden;background:var(--crema)}
@media(min-width:600px){body{background:#e3dfd3}.comp{margin:24px 0;min-height:0;border-radius:28px;box-shadow:0 30px 70px -20px rgba(13,27,38,.45);overflow:hidden}}
.bar{height:8px;position:relative;overflow:hidden;background:linear-gradient(90deg,#8a6a22,#c9a03f,#b8902f,#d9b455,#8a6a22)}
.bar i{position:absolute;top:0;bottom:0;left:0;width:45%;background:linear-gradient(100deg,transparent,rgba(255,250,215,.95),transparent);transform:translateX(-120%);animation:barra 3.4s ease-in-out infinite;will-change:transform}
@keyframes barra{0%{transform:translateX(-120%)}60%,100%{transform:translateX(260%)}}
.hd{display:flex;justify-content:space-between;align-items:center;padding:22px 24px 0}
.lg{background:var(--navy);border-radius:14px;padding:12px 18px;box-shadow:0 10px 18px -8px rgba(13,27,38,.5)}.lg img{width:112px;display:block}
.meta{text-align:right;font-size:13px;color:var(--gris);line-height:1.6}.meta b{font:600 13px Oswald,sans-serif;letter-spacing:.2em;color:var(--navy)}
.scene{perspective:900px;margin:30px 16px 0}
.stack{position:relative;transform-origin:50% 100%}
.l1,.l2{position:absolute;left:0;right:0;border-radius:26px}
.l1{top:20px;bottom:-20px;margin:0 30px;background:#9db0bf;opacity:.6}
.l2{top:10px;bottom:-10px;margin:0 15px;background:#4a6578;opacity:.85}
.card{position:relative;z-index:2;border-radius:26px;overflow:hidden;padding:26px 24px;color:#fff;background:linear-gradient(160deg,#233d51,#14283a 55%,#0b1722);
 box-shadow:0 2px 0 rgba(255,255,255,.35) inset,0 -6px 12px rgba(0,0,0,.35) inset,0 28px 28px -16px rgba(13,27,38,.65)}
.card:before{content:"";position:absolute;left:0;right:0;top:0;height:46%;background:linear-gradient(rgba(255,255,255,.16),rgba(255,255,255,.02))}
.card .wm{position:absolute;right:-14px;bottom:-18px;width:210px;opacity:.14}
.card>*{position:relative}.card>.wm{position:absolute}
.cap{font:500 12px Oswald,sans-serif;letter-spacing:.3em;color:var(--gold)}
.cli{font:700 22px 'Playfair Display',serif;margin-top:8px;color:#e9e3d3;overflow-wrap:anywhere}
.tot{display:inline-block;position:relative;font:800 clamp(40px,12vw,58px)/1.1 'Playfair Display',serif;margin-top:4px;color:var(--gold);
 background:linear-gradient(100deg,#d4a843 38%,#fff3c0 50%,#d4a843 62%) 120% 0/260% 100%;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:brillo 4.2s ease-in-out infinite;filter:drop-shadow(0 3px 5px rgba(0,0,0,.45))}
@keyframes brillo{0%{background-position:120% 0}55%,100%{background-position:-20% 0}}
.sal{font-size:12.5px;color:#9fb0bc;margin-top:4px}.sal span{white-space:nowrap}
.sp{position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;pointer-events:none;opacity:0;animation:tw 3.2s ease-in-out infinite;z-index:3}
.sp:before,.sp:after{content:"";position:absolute;left:50%;top:50%;background:#fff6d0;border-radius:2px;transform:translate(-50%,-50%)}
.sp:before{width:2px;height:16px}.sp:after{width:16px;height:2px}
@keyframes tw{0%,70%,100%{opacity:0;transform:scale(.2) rotate(0)}80%{opacity:1;transform:scale(1) rotate(45deg)}90%{opacity:.5;transform:scale(.6) rotate(80deg)}}
.panel-w{position:relative;margin:34px 16px 0}
.slot{position:absolute;z-index:4;left:-6px;right:-6px;top:-8px;height:12px;border-radius:8px;background:linear-gradient(#2c4458,#0b1722);box-shadow:0 6px 10px rgba(13,27,38,.4);opacity:0;pointer-events:none}
.panel{background:#fff;border-radius:22px;padding:18px 20px 6px;box-shadow:0 16px 28px -14px rgba(13,27,38,.4);overflow:hidden}
.panel h3{font:600 12px Oswald,sans-serif;letter-spacing:.3em;color:#7a6a45;margin-bottom:2px}
.r{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1.5px solid #ece6d6}.r:last-child{border:0}
.n{font:600 17px Inter}.n small{display:block;font:400 13px Inter;color:var(--gris);margin-top:2px}.i{font:600 17px Inter;white-space:nowrap}
.pie{padding:24px 24px 0;font-size:12.5px;color:var(--gris);line-height:1.5}
.pie .c{border-top:1.5px solid #d9d1bd;padding-top:14px;text-align:center;font-size:16px}.pie b{color:var(--navy)}.pie .c b{display:block;font-size:clamp(25px,8vw,31px);line-height:1.25;white-space:nowrap}.pie .l2t{margin-top:10px;text-align:center;font-size:12px}
@media (prefers-reduced-motion:reduce){.bar i,.tot,.sp{animation:none!important}.tot{background:none;-webkit-text-fill-color:var(--gold)}}
`;

// El guion de la animación es el del prototipo aprobado. Se le pasan los datos por `__DATOS__`.
const JS_DIGITAL = `
(function(){
var DATOS=__DATOS__;
var $=function(i){return document.getElementById(i)};
var reduce=matchMedia('(prefers-reduced-motion: reduce)');
var anims=[],playing=false,skipFn=null;
function esc(t){return String(t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function render(){
  var html='';DATOS.filas.forEach(function(f){html+='<div class="r"><div class="n">'+esc(f.producto)+(f.detalle?'<small>'+esc(f.detalle)+'</small>':'')+'</div><div class="i">'+esc(f.importe)+'</div></div>'});
  $('rows').innerHTML=html;
}
function sparkles(){
  var c=$('card');c.querySelectorAll('.sp').forEach(function(s){s.remove()});
  var pts=[[22,34],[58,40],[36,70],[14,86],[78,82],[92,78],[48,92],[66,60]];
  pts.forEach(function(p,i){var s=document.createElement('span');s.className='sp';s.style.left=p[0]+'%';s.style.top=p[1]+'%';s.style.animationDelay=(i*0.55)+'s';s.style.animationDuration=(2.8+(i%3)*.6)+'s';c.appendChild(s)});
}
function finishAll(){anims.forEach(function(a){a.onfinish=null});anims.forEach(function(a){try{a.finish()}catch(e){}});anims.forEach(function(a){try{a.cancel()}catch(e){}});anims=[];playing=false;if(skipFn){document.removeEventListener('pointerdown',skipFn);skipFn=null}}
function A(el,kf,o){var a=el.animate(kf,Object.assign({fill:'both'},o));anims.push(a);return a}
function play(){
  finishAll();render();
  if(reduce.matches){var a=A($('comp'),[{opacity:.4},{opacity:1}],{duration:250});a.onfinish=function(){finishAll()};playing=true;return}
  playing=true;
  var E='cubic-bezier(.2,.9,.25,1)',rows=[].slice.call($('rows').children),n=rows.length;
  var step=Math.max(60,Math.min(150,2300/n)),T0=1050;
  A($('hd'),[{opacity:0,transform:'translateY(-10px)'},{opacity:1,transform:'none'}],{duration:350,easing:'ease-out'});
  var vh=Math.max(innerHeight,500);
  A($('l2'),[{transform:'translateY('+vh+'px)'},{transform:'none'}],{duration:850,delay:130,easing:E});
  A($('l1'),[{transform:'translateY('+vh+'px)'},{transform:'none'}],{duration:850,delay:220,easing:E});
  A($('stack'),[{transform:'translateY('+vh+'px) rotateX(28deg) scale(.9)'},{transform:'none'}],{duration:850,easing:E});
  A($('tot'),[{opacity:0,transform:'scale(.85)'},{opacity:1,transform:'none'}],{duration:320,delay:380,easing:'ease-out'});
  [$('cli'),$('sal')].forEach(function(el,i){A(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:300,delay:520+i*140,easing:'ease-out'})});
  var pn=$('panel'),full=pn.getBoundingClientRect().height,head=62,dur=n*step+200;
  A($('slot'),[{opacity:1},{opacity:1,offset:.93},{opacity:0}],{duration:dur+250,delay:T0-150});
  A(pn,[{height:head+'px'},{height:full+'px'}],{duration:dur,delay:T0,easing:'steps('+(n+1)+',end)'});
  A($('pw'),[{opacity:0},{opacity:1}],{duration:150,delay:T0-120});
  rows.forEach(function(r,i){A(r,[{opacity:0,transform:'translateY(-16px)'},{opacity:1,transform:'none'}],{duration:260,delay:T0+i*step,easing:'ease-out'})});
  A($('pie'),[{opacity:0},{opacity:1}],{duration:350,delay:T0+dur-100});
  var last=anims[anims.length-1];last.onfinish=function(){finishAll()};
  skipFn=function(){finishAll()};
  setTimeout(function(){if(playing)document.addEventListener('pointerdown',skipFn)},0);
}
sparkles();render();
// Solo la primera vez que se abre en este celular hay animación; las siguientes ya aparece armado. En la vista previa (siempre) se repite.
var clave='lt-comprobante-visto-'+DATOS.clave,visto=false;
if(!DATOS.siempre){try{visto=localStorage.getItem(clave)}catch(e){}}
if(!visto){if(!DATOS.siempre){try{localStorage.setItem(clave,'1')}catch(e){}}if(document.fonts&&document.fonts.ready){document.fonts.ready.then(play)}else play()}
})();
`;

/** Página digital. `siempre`: anima cada vez (para la vista previa); si no, solo la primera vez en ese navegador. */
export const htmlComprobanteDigital = (d, { logo, fuentesCss = '', siempre = false }) => {
  const datos = {
    clave: d.numero, siempre,
    filas: d.filas.map((f) => ({ producto: f.producto, detalle: detalleKg(f), importe: pesos(f.importe) })),
  };
  const cuerpo = `<main class="comp" id="comp">
<div class="bar"><i></i></div>
<header class="hd" id="hd"><div class="lg"><img alt="Frigorífico La Trinidad" src="${esc(logo)}"></div><div class="meta"><b>COMPROBANTE DE VENTA</b><br>N° ${esc(d.numero)}<br>${esc(d.fecha)}</div></header>
<div class="scene"><div class="stack" id="stack"><div class="l1" id="l1"></div><div class="l2" id="l2"></div>
<div class="card" id="card"><img class="wm" alt="" src="${esc(logo)}"><div class="cap">TOTAL A PAGAR</div><div class="cli" id="cli">${esc(d.cliente)}</div><div class="tot" id="tot" style="white-space:nowrap;font-size:min(clamp(40px,12vw,58px),${tamTotal(pesos(d.total), 58, 11)}px)">${esc(pesos(d.total))}</div><div class="sal" id="sal">${d.saldo ? `<span>Saldo anterior ${esc(pesos(d.saldo.anterior))}</span> · <span>Saldo actual ${esc(pesos(d.saldo.actual))}</span>` : ''}</div></div></div></div>
<div class="panel-w" id="pw"><div class="slot" id="slot"></div><section class="panel" id="panel"><h3>DETALLE</h3><div id="rows"></div></section></div>
<footer class="pie" id="pie"><div class="c">Pedidos por WhatsApp<b>${esc(D.whatsappPedidos)}</b></div><div class="l2t">No válido como factura · <b>Gracias por elegirnos</b></div></footer>
</main>
<script>${JS_DIGITAL.replace('__DATOS__', JSON.stringify(datos).replace(/</g, '\\u003c'))}</script>`;
  return base(fuentesCss, CSS_DIGITAL, cuerpo, `Comprobante ${d.cliente}`);
};
