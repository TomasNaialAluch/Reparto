// Arma la versión para mirar del árbol de la app (src/utils/arbolApp.js): `npm run mapa -- salida.html`.
// Un solo archivo, con el estilo del árbol de contactos: cajas azul y dorado, unidas con líneas.
import { writeFileSync } from 'node:fs';
import { ARBOL } from '../src/utils/arbolApp.js';

const PERMISO = { todos: 'Todo el equipo', kilos: 'Quien pesa', facturar: 'Quien factura', reparto: 'Quien reparte' };
const quien = (p) => ['Gerentes', ...p.map((x) => PERMISO[x])].filter((x) => x);
const datos = ARBOL.map((s) => ({
  id: s.id, nombre: s.nombre, que: s.que,
  pantallas: s.pantallas.map((p) => ({
    id: p.id, nombre: p.nombre, que: p.que, lleva: p.lleva, quien: (p.permiso || []).includes('todos') ? [PERMISO.todos] : quien(p.permiso || []),
    filas: [
      ...p.acciones.map((a) => ({ t: 'hacer', nombre: a.nombre, que: a.que, quien: quien(a.permiso), pide: a.campos.filter((c) => !c.opcional).map((c) => c.nombre), ...(a.irreversible ? { ojo: a.irreversible } : {}) })),
      ...p.consultas.map((c) => ({ t: 'preguntar', nombre: c, quien: (p.permiso || []).includes('todos') ? [PERMISO.todos] : quien(p.permiso || []) })),
      ...p.aMano.map((c) => ({ t: 'mano', nombre: c, quien: [] })),
    ],
  })),
}));

const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mapa de Mi Reparto</title>
<meta name="claude:search" content="Mapa en forma de árbol de una app de reparto de carne: secciones, pantallas y todo lo que se puede hacer o preguntar en cada una. Se toca una caja para abrirla, y tiene buscador y filtros. Azul marino y dorado.">
<style>
:root{color-scheme:light;--azul:#0f2336;--dorado:#e8c277;--linea:#8a99a6;--borde:#cfd8df;--suave:#4f5d68;--fondo:#eef1f4}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--fondo);color:#17222c;font:16px/1.5 Inter,system-ui,sans-serif;overflow-x:clip}
header{background:var(--azul);color:#fff;padding:26px 16px 24px}
header>div,main{max-width:1240px;margin:0 auto}
h1{margin:0;font-size:34px;line-height:1.1}header p{margin:8px 0 0;max-width:62ch;color:#dbe3ea}
main{padding:22px 16px 48px}
button,input,select{font:inherit;color:inherit}
button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #b98524;outline-offset:2px}
.raiz{display:table;margin:0 auto;background:var(--azul);color:var(--dorado);font-weight:700;padding:9px 20px;border:0;min-height:44px;cursor:pointer}
.tronco{height:22px;width:2px;background:var(--linea);margin:0 auto}
.arbol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr))}
.arbol>li{position:relative;padding:22px 6px 0}
.arbol>li::before{content:"";position:absolute;top:0;left:0;right:0;border-top:2px solid var(--linea)}
.arbol>li:first-child::before{left:50%}.arbol>li:last-child::before{right:50%}
.arbol>li::after{content:"";position:absolute;top:0;left:50%;height:22px;border-left:2px solid var(--linea)}
.rama{width:100%;min-height:76px;text-align:left;background:#fff;border:1px solid var(--borde);border-top:4px solid var(--dorado);padding:8px 10px;cursor:pointer;display:block}
.rama strong{display:block;line-height:1.25}.rama span,.hoja span{font-size:13px;color:var(--suave)}
.hoja{position:relative;width:100%;min-height:44px;margin-top:12px;text-align:left;background:#fafbfc;border:1px solid var(--borde);padding:7px 9px;cursor:pointer;display:block;font-size:15px;line-height:1.3}
.hoja::before{content:"";position:absolute;left:50%;top:-13px;height:12px;border-left:2px solid var(--linea)}
.hoja b{display:block;font-weight:600}
[aria-pressed=true]{background:var(--azul)!important;color:#fff;border-color:var(--azul)}[aria-pressed=true] span{color:var(--dorado)}
.det{margin-top:30px;background:#fff;border:1px solid var(--borde)}
.det>div{padding:14px 16px}.cab{background:var(--azul);color:#fff}.cab h2{margin:0;font-size:22px;color:var(--dorado)}.cab p{margin:4px 0 0}
.lleva{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;font-size:15px}
.lleva button{background:none;border:1px solid var(--dorado);color:var(--dorado);min-height:44px;padding:6px 12px;cursor:pointer}
.barra{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px;border-bottom:1px solid var(--borde)}
.barra label{font-size:14px;color:var(--suave)}.barra input,.barra select{display:block;width:100%;min-height:44px;padding:8px 10px;border:1px solid var(--linea);background:#fff;color:#17222c;font-size:16px;border-radius:0}
.lista{list-style:none;margin:0;padding:0 16px;display:grid;grid-template-columns:1fr 1fr;gap:12px}
.lista li{border:1px solid var(--borde);border-left:1px solid var(--borde);padding:10px 12px}
.lista p{margin:2px 0 0;font-size:15px}.lista strong{display:block;line-height:1.3}
.et{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;font-size:13px}.et span{border:1px solid var(--borde);background:#f4f6f8;padding:2px 8px}
.et .si{background:#e4f2e8;border-color:#a9d0b5;color:#1b5a31}.et .no{background:#f3ead7;border-color:#d9bd84;color:#6b4a0c}
.lista .ojo{color:#a3231b;font-size:14px;margin-top:6px}
.pie{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.pie button{min-height:44px;padding:8px 16px;background:var(--azul);color:#fff;border:0;cursor:pointer}.pie button:disabled{opacity:.35;cursor:default}
.nada{padding:24px 16px}
@media(max-width:900px){.arbol{display:block;margin-left:10px;border-left:2px solid var(--linea)}.tronco{margin:0 0 0 10px}.raiz{margin:0}
.arbol>li{padding:12px 0 0 18px}.arbol>li::before{left:0!important;right:auto!important;width:18px;top:40px}.arbol>li::after{display:none}
.arbol>li:last-child::after{display:block;left:-2px;top:41px;bottom:0;height:auto;border-left:2px solid var(--fondo)}
.rama{min-height:0}.hojas{margin-left:14px;border-left:2px solid var(--linea);padding-left:14px}.hojas[hidden]{display:none}.hoja{margin-top:8px}.hoja::before{left:-15px;top:50%;width:14px;height:0;border-left:0;border-top:2px solid var(--linea)}
.barra,.lista{grid-template-columns:minmax(0,1fr)}h1{font-size:30px}}
</style></head><body>
<header><div><h1>Mapa de Mi Reparto</h1><p>Todo lo que hay en la app y lo que le podés pedir al asistente. Tocá una sección o una pantalla para abrirla.</p></div></header>
<main>
<button type="button" class="raiz" id="raiz">Mi Reparto</button><div class="tronco"></div>
<ul class="arbol" id="arbol"></ul>
<section class="det" id="det" aria-live="polite">
<div class="cab" id="cab"></div>
<div class="barra">
<label for="buscar">Buscar<input id="buscar" type="search" placeholder="Ej: anular, cheque, precio" autocomplete="off"></label>
<label for="tipo">Qué ver<select id="tipo"><option value="">Todo</option><option value="hacer">Lo que hace el asistente</option><option value="preguntar">Lo que le podés preguntar</option><option value="ojo">Lo que no se puede deshacer</option><option value="mano">Lo que se hace a mano</option></select></label>
<label for="quien">Quién puede<select id="quien"><option value="">Cualquiera</option><option>Quien pesa</option><option>Quien factura</option><option>Quien reparte</option></select></label>
</div>
<div id="cuenta" style="font-size:15px"></div>
<ul class="lista" id="lista"></ul>
<div class="pie"><button type="button" id="antes">Anterior</button><span id="pag"></span><button type="button" id="mas">Siguiente</button></div>
</section>
</main>
<script>{
const ARBOL=${JSON.stringify(datos).replace(/</g, '\\u003c')};
const POR=12,$=(i)=>document.getElementById(i);
const pantallas=ARBOL.flatMap((s)=>s.pantallas.map((p)=>({...p,seccion:s})));
let sel={tipo:'raiz'},pag=0;
const limpio=(t)=>t.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e;};
const plural=(n,u,v)=>n+' '+(n===1?u:v);
const elegir=(n,bajar)=>{sel=n;pag=0;dibujar();if(bajar)$('det').scrollIntoView({block:'start'});};
const actuales=()=>sel.tipo==='raiz'?pantallas:pantallas.filter((p)=>sel.tipo==='seccion'?p.seccion.id===sel.id:p.id===sel.id);
function dibujar(){
  $('raiz').setAttribute('aria-pressed',sel.tipo==='raiz');
  $('arbol').replaceChildren(...ARBOL.map((s)=>{
    const li=el('li'),r=el('button','rama');r.type='button';
    r.append(el('strong','',s.nombre),el('span','',plural(s.pantallas.length,'pantalla','pantallas')));
    r.setAttribute('aria-pressed',sel.tipo==='seccion'&&sel.id===s.id);r.onclick=()=>elegir({tipo:'seccion',id:s.id},innerWidth>900);
    const h=el('div','hojas');h.hidden=innerWidth<=900&&!(sel.id===s.id||s.pantallas.some((p)=>p.id===sel.id&&sel.tipo==='pantalla'));
    s.pantallas.forEach((p)=>{const b=el('button','hoja');b.type='button';const n=p.filas.filter((f)=>f.t==='hacer').length;
      b.append(el('b','',p.nombre),el('span','',n?plural(n,'acción','acciones'):'para mirar'));
      b.setAttribute('aria-pressed',sel.tipo==='pantalla'&&sel.id===p.id);b.onclick=()=>elegir({tipo:'pantalla',id:p.id},true);h.append(b);});
    li.append(r,h);return li;}));
  const n=sel.tipo==='seccion'?ARBOL.find((s)=>s.id===sel.id):sel.tipo==='pantalla'?pantallas.find((p)=>p.id===sel.id):{nombre:'Toda la app',que:'Las '+pantallas.length+' pantallas juntas.'};
  $('cab').replaceChildren(el('h2','',n.nombre),el('p','',n.que));
  if(n.lleva&&n.lleva.length){const d=el('div','lleva');d.append(el('span','','Lleva a'));n.lleva.forEach((id)=>{const p=pantallas.find((x)=>x.id===id);if(!p)return;const b=el('button','',p.nombre);b.type='button';b.onclick=()=>elegir({tipo:'pantalla',id},true);d.append(b);});$('cab').append(d);}
  lista();
}
function lista(){
  const q=limpio($('buscar').value.trim()),t=$('tipo').value,w=$('quien').value;
  const filas=actuales().flatMap((p)=>p.filas.map((f)=>({...f,p}))).filter((f)=>(!t||(t==='ojo'?f.ojo:f.t===t))&&(!w||f.quien.includes(w)||f.quien.includes('Todo el equipo'))&&(!q||limpio([f.nombre,f.que||'',f.p.nombre].join(' ')).includes(q)));
  const total=Math.max(1,Math.ceil(filas.length/POR));pag=Math.min(pag,total-1);
  $('cuenta').textContent=filas.length?plural(filas.length,'cosa','cosas'):'No hay nada con esos filtros. Probá con otra palabra o elegí “Todo”.';
  $('lista').replaceChildren(...filas.slice(pag*POR,pag*POR+POR).map((f)=>{
    const li=el('li');li.append(el('strong','',f.nombre));if(f.que)li.append(el('p','',f.que));
    if(f.ojo)li.append(el('p','ojo','No se puede deshacer. '+f.ojo));
    const e=el('div','et');e.append(el('span',f.t==='mano'?'no':'si',f.t==='mano'?'Se hace a mano':f.t==='hacer'?'El asistente lo hace':'Se lo podés preguntar'));
    if(sel.tipo!=='pantalla')e.append(el('span','',f.p.nombre));
    if(f.quien.length)e.append(el('span','',f.quien.join(', ')));
    if(f.pide&&f.pide.length)e.append(el('span','','Pide: '+f.pide.join(', ').toLowerCase()));
    li.append(e);return li;}));
  $('pag').textContent='Página '+(pag+1)+' de '+total;$('antes').disabled=pag===0;$('mas').disabled=pag>=total-1;
}
$('raiz').onclick=()=>elegir({tipo:'raiz'});
for(const i of ['buscar','tipo','quien'])$(i).addEventListener('input',()=>{pag=0;lista();});
$('antes').onclick=()=>{pag-=1;lista();$('det').scrollIntoView();};$('mas').onclick=()=>{pag+=1;lista();$('det').scrollIntoView();};
let ancho=innerWidth;addEventListener('resize',()=>{if((ancho<=900)!==(innerWidth<=900))dibujar();ancho=innerWidth;});
dibujar();
}</script></body></html>
`;
const salida = process.argv[2] || 'mapa.html';
writeFileSync(salida, html);
const n = (t) => datos.flatMap((s) => s.pantallas).flatMap((p) => p.filas).filter((f) => f.t === t).length;
console.log(`${salida}: ${n('hacer')} acciones, ${n('preguntar')} consultas, ${n('mano')} a mano`);
