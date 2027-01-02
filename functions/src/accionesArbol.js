// El asistente y el árbol de la app (src/utils/arbolApp.js → compartido/arbolApp.js, la única fuente):
//  - ver_mapa: mira primero las ramas grandes y abre solo la que necesita;
//  - preparar_accion: arma la tarjeta de cualquier acción. No guarda nada: la persona confirma y guarda la página
//    con su propia cuenta (src/acciones/ejecutores.js).
// Depende solo de `db`: se prueba con una base de mentira.
import { ARBOL, buscarAccion, buscarPantalla, DIAS, docRecorrido, numeroDia, puedeHacer, puedeLeer, puedeVer } from './compartido/arbolApp.js';
import { aparatoParaElegir, noticiaParaElegir, huella, leerRuta, revisarCampo } from './compartido/camposAccion.js';
import { idBoleta } from './compartido/boletas.js';
import { esDeCuenta } from './compartido/ajustesBoleta.js';
import { avisoYaEnviada, motivoNoAnulableBoleta, motivoNoBorrable, motivoNoEditable } from './compartido/boletasVenta.js';
import { configVigente } from './compartido/clientesFijos.js';
import { configMapa } from './compartido/mapaReparto.js';
import { normalizarNombre } from './compartido/nombres.js';
import { boletasRecientes, ultimoCobrado } from './ultimoPrecio.js';

const MAX_ESCANEO = 2000;
const MAX_FILAS = 80;
const FACTOR_PRECIO_ATIPICO = 3; // el mismo que usa la página al cargar mercadería
const DE_PLATA = ['monto', 'total', 'importe', 'precio', 'precioKg', 'amount', 'billAmount', 'finalBalance', 'saldoFinal', 'sueldoSemanal'];

const plata = (n) => `$ ${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
const fechaCorta = (f) => String(f).replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');

const escribir = (clave, v) => {
  if (v === undefined || v === null || v === '') return '';
  if (Array.isArray(v)) return v.map((x) => escribir('', x)).filter(Boolean).join(' | ');
  if (typeof v === 'object') return '';
  if (DE_PLATA.includes(clave) && Number.isFinite(Number(v))) return plata(v);
  if (clave === 'amount') return `$ ${v}`;
  if (clave === 'kg') return `${String(v).replace('.', ',')} kg`;
  if (clave === 'numero') return `N° ${v}`;
  return fechaCorta(v);
};
/** Cómo se nombra un documento o un renglón en la tarjeta: "Nalga · 30 kg · $ 9.000". */
const nombrar = (dato, muestra) => (muestra.map((m) => (m === '' ? escribir('', dato) : escribir(m, leerRuta(dato, m)))).filter(Boolean).join(' · ') || 'sin nombre').slice(0, 160);

const describirCampo = (c) => {
  const base = { dato: c.k, es: c.nombre, ...(c.opcional ? { opcional: true } : {}), ...(c.porDefecto !== undefined ? { siNoSeDice: c.porDefecto } : {}) };
  if (c.tipo === 'lista') return { ...base, tipo: 'lista de objetos', cadaUno: c.campos.map(describirCampo) };
  if (c.tipo === 'ref') return { ...base, tipo: c.porNombre ? `nombre o id (${c.coleccion})` : `id de ${c.coleccion}, buscalo con consultar o buscar_texto` };
  if (c.tipo === 'item') return { ...base, tipo: `texto que lo identifica, o su lugar en ${c.en} empezando en 1` };
  if (c.tipo === 'opcion' || c.tipo === 'varias') return { ...base, tipo: c.tipo === 'varias' ? 'lista con una o más de' : 'una de', opciones: c.opciones };
  return { ...base, tipo: { monto: 'pesos (número)', kg: 'kilos (número)', numero: 'número', fecha: 'AAAA-MM-DD', hora: 'HH:MM', si_no: 'true o false', texto: 'texto' }[c.tipo] };
};

/** Un error que el modelo puede leer y contarle a la persona. */
class Falta extends Error {
  constructor(mensaje, extra) { super(mensaje); this.extra = extra; }
}

export const crearAccionesArbol = ({ db, permisos = [], hoy, acciones, idAccion }) => {
  const visible = (acc) => puedeHacer(acc, permisos);
  const resumenAccion = (a) => ({ id: a.id, nombre: a.nombre, que: a.que, ...(a.herramienta ? { usar: a.herramienta } : {}), ...(a.muestra ? { soloMuestra: true } : {}), ...(a.irreversible ? { noSeDeshace: true } : {}) });

  const verMapa = ({ rama } = {}) => {
    const pedido = String(rama || '').trim();
    const secciones = ARBOL.map((s) => ({ ...s, pantallas: s.pantallas.filter((p) => puedeVer(p, permisos) || p.acciones.some(visible)) })).filter((s) => s.pantallas.length);
    const comoSeccion = (s) => ({ id: s.id, nombre: s.nombre, que: s.que, pantallas: s.pantallas.map((p) => ({ id: p.id, nombre: p.nombre, que: p.que })) });
    if (!pedido) return { secciones: secciones.map((s) => ({ id: s.id, nombre: s.nombre, que: s.que, pantallas: s.pantallas.map((p) => `${p.id}: ${p.nombre}`) })), sigue: 'Abrí solo la rama que necesitás con ver_mapa(rama: id de la sección, pantalla o acción).' };
    const seccion = secciones.find((s) => s.id === pedido);
    const pantalla = buscarPantalla(pedido);
    // "inicio" nombra a la sección y a su pantalla: con una sola pantalla útil, gana la pantalla.
    if (pantalla && secciones.some((s) => s.pantallas.some((p) => p.id === pantalla.id))) {
      return {
        id: pantalla.id, nombre: pantalla.nombre, que: pantalla.que, ruta: pantalla.ruta, ...(pantalla.solapas ? { solapas: pantalla.solapas } : {}),
        seConsulta: pantalla.consultas, datosEn: pantalla.colecciones.filter((c) => puedeLeer(c, permisos)), llevaA: pantalla.lleva,
        acciones: pantalla.acciones.filter(visible).map(resumenAccion), soloAMano: pantalla.aMano,
      };
    }
    if (seccion) return comoSeccion(seccion);
    const accion = buscarAccion(pedido);
    if (accion && visible(accion)) {
      return { ...resumenAccion(accion), pantalla: accion.pantalla, ...(accion.herramienta ? {} : { datos: accion.campos.map(describirCampo), ...(accion.algunoDe ? { alMenosUnoDe: accion.algunoDe } : {}) }), ...(accion.irreversible ? { cuidado: accion.irreversible } : {}), ...(accion.aviso ? { aviso: accion.aviso } : {}) };
    }
    return { error: accion || pantalla ? 'La persona no tiene permiso para eso.' : `No existe la rama "${pedido}".`, ramas: secciones.map((s) => s.id) };
  };

  // ── Preparar una acción ───────────────────────────────────────────────────

  const leerDoc = async (coleccion, id) => {
    if (!/^[^/]{1,300}$/.test(id) || id === '.' || id === '..') return null;
    const s = await db.collection(coleccion).doc(id).get();
    return s.exists ? { id, ...s.data() } : null;
  };
  const cache = new Map();
  const listar = (coleccion) => {
    if (!cache.has(coleccion)) cache.set(coleccion, db.collection(coleccion).limit(MAX_ESCANEO).get().then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    return cache.get(coleccion);
  };

  const FUENTES = {
    semana: async () => {
      const s = await db.collection('gestion_semanal').where('cerrada', '==', false).get();
      return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.fechaInicio).localeCompare(String(a.fechaInicio)))[0] || null;
    },
    recorrido: async (ctx) => {
      if (!ctx.datos.dia) throw new Falta('Falta el día.');
      const uniones = (await leerDoc('pedidos_recorridos', 'uniones'))?.dias || {};
      return await leerDoc('pedidos_recorridos', docRecorrido(ctx.datos.dia, uniones)) || { paradas: [] };
    },
    mapa: async () => configMapa(await leerDoc('pedidos_config', 'mapa_reparto')),
    fijos: async () => configVigente(await leerDoc('pedidos_config', 'clientes_fijos')),
    bot: async () => ({ enlaceChat: true, recomendarCuenta: false, minimoPresupuestoKg: 50, ...(await leerDoc('pedidos_config', 'bot')) }),
    aparatos: async (ctx) => {
      if (!ctx.docs.persona) throw new Falta('Falta la persona.');
      const s = await db.collection('equipo_aparatos').where('mail', '==', ctx.docs.persona.id).limit(200).get();
      return s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((a) => a.estado === 'abierto').sort((a, b) => b.ultima - a.ultima || (a.id < b.id ? 1 : -1)).map(aparatoParaElegir);
    },
    noticias: async () => ((await leerDoc('pantalla_publicidad', 'hoy'))?.noticias?.items || []).map(noticiaParaElegir),
    localidades: async () => (await leerDoc('pedidos_config', 'zonas_reparto'))?.dias || {},
  };
  /** `ctx.docs` tiene lo ya resuelto (el documento entero de cada dato) y las fuentes de arriba, leídas una sola vez. */
  const valorDe = async (ctx, ruta) => {
    const raiz = ruta.split('.')[0];
    if (!(raiz in ctx.docs) && FUENTES[raiz]) ctx.docs[raiz] = await FUENTES[raiz](ctx);
    const llena = ruta.replace(/\{(\w+)\}/g, (_, k) => ctx.docs[k]?.id ?? (numeroDia(ctx.datos[k]) > 0 ? numeroDia(ctx.datos[k]) : ctx.datos[k]));
    return leerRuta(ctx.docs, llena);
  };

  /** Una fila de Mi Reparto que todavía no es boleta propia: alcanza para mostrarla. */
  const filaDeReparto = async (id) => {
    const m = /^reparto_([^_/]+)_(.+)$/.exec(id);
    const r = m && await leerDoc('repartos', m[1]);
    const c = (r?.clientes || r?.clients || []).find((x, k) => String(x.id ?? `pos${k}`) === m[2]);
    return c ? { id, clienteNombre: c.clientName, fecha: r.date, total: Number(c.billAmount) || 0, renglones: [], soloMonto: true } : null;
  };

  const resolverRef = async (c, crudo, accion) => {
    const pedido = String(typeof crudo === 'object' ? crudo?.id || crudo?.nombre || '' : crudo).trim();
    if (!pedido) throw new Falta(`Falta: ${c.nombre}.`);
    const nombre = c.muestra[0];
    let d = await leerDoc(c.coleccion, pedido);
    if (!d && c.coleccion === 'boletas_venta' && accion.id === 'boleta_kilos') d = await filaDeReparto(pedido);
    if (!d && !c.porNombre) throw new Falta(`${c.nombre}: necesito el id. Buscalo en ${c.coleccion} con consultar o buscar_texto; si hay más de uno, preguntale cuál.`);
    if (!d) {
      const lista = (await listar(c.coleccion)).filter((x) => (!c.rol || x.roles?.[c.rol]) && (c.archivados ? x.activo === false : x.activo !== false || ['pedidos_promociones', 'pedidos_faq', 'pedidos_zonas', 'equipo'].includes(c.coleccion)));
      const formas = (x) => [x[nombre], ...(x.alias || [])].map(normalizarNombre).filter(Boolean);
      const aguja = normalizarNombre(pedido);
      const exactos = lista.filter((x) => formas(x).includes(aguja));
      const candidatos = exactos.length ? exactos : lista.filter((x) => formas(x).some((f) => f.includes(aguja) || (f.length >= 3 && aguja.includes(f))));
      if (!candidatos.length) throw new Falta(`No encuentro "${pedido}" (${c.nombre}). Preguntale cuál es.`, { existentes: lista.slice(0, 30).map((x) => x[nombre]) });
      if (candidatos.length > 1) throw new Falta(`Hay varios que coinciden con "${pedido}". Preguntale cuál es.`, { opciones: candidatos.slice(0, 10).map((x) => x[nombre]) });
      [d] = candidatos;
    }
    return { doc: d, valor: { id: d.id, nombre: nombrar(d, c.muestra) } };
  };

  const resolverItem = async (c, crudo, ctx) => {
    const lista = await valorDe(ctx, c.en) || [];
    const textos = lista.map((x) => nombrar(x, c.muestra));
    const opciones = { opciones: textos.slice(0, 40).map((t, i) => `${i + 1}) ${t}`) };
    if (!lista.length) throw new Falta(`No hay nada cargado para elegir (${c.nombre}).`);
    const pedido = typeof crudo === 'object' ? crudo?.id ?? crudo?.texto ?? '' : crudo;
    if (pedido === undefined || pedido === null || pedido === '') throw new Falta(`Falta: ${c.nombre}. Preguntale cuál es.`, opciones);
    let i = -1;
    if (typeof pedido === 'string') {
      const aguja = normalizarNombre(pedido);
      const buscar = (cumple) => { const r = lista.map((x, k) => (cumple(x, normalizarNombre(textos[k])) ? k : -1)).filter((k) => k >= 0); return r; };
      const hallados = [(x) => x?.id === pedido, (_, t) => t === aguja, (_, t) => t.includes(aguja)].map(buscar).find((r) => r.length) || [];
      if (hallados.length > 1) throw new Falta(`Hay varios que coinciden con "${pedido}". Preguntale cuál es.`, { opciones: hallados.slice(0, 20).map((k) => `${k + 1}) ${textos[k]}`) });
      if (hallados.length) [i] = hallados;
    }
    if (i < 0 && /^\d+$/.test(String(pedido))) i = Number(pedido) - 1;
    if (!lista[i]) throw new Falta(`No encuentro "${pedido}" (${c.nombre}).`, opciones);
    return { doc: lista[i], valor: { pos: i, huella: huella(lista[i]), texto: textos[i] } };
  };

  /** Si no dijo el precio: el de la ficha del cliente (o el último que se le cobró), o el último que cobró el proveedor. */
  const boletasDe = {}; // se leen una sola vez por cliente
  const precioGuardado = async (ctx, producto) => {
    if (!producto) return null;
    if (ctx.docs.proveedor?.preciosPorCorte) return ctx.docs.proveedor.preciosPorCorte.find((p) => p.corteNormalizado === normalizarNombre(producto.nombre))?.precioKg || null;
    const idCliente = ctx.docs.cliente?.id || ctx.docs.boleta?.clienteId;
    if (!ctx.docs.cliente && idCliente) ctx.docs.cliente = await leerDoc('contactos', idCliente);
    const deFicha = ctx.docs.cliente?.precios?.[producto.id]?.precioKg;
    if (deFicha || !ctx.docs.cliente) return deFicha || null;
    boletasDe[ctx.docs.cliente.id] ||= boletasRecientes(db, ctx.docs.cliente.id);
    return ultimoCobrado(await boletasDe[ctx.docs.cliente.id], producto)?.precioKg || null;
  };

  const resolverCampos = async (campos, crudos, ctx) => {
    const datos = {};
    const errores = [];
    let extra;
    ctx.datos = ctx.padre ? { ...ctx.padre, ...datos } : datos;
    for (const c of campos) {
      const crudo = crudos?.[c.k];
      const vacio = crudo === undefined || crudo === null || (crudo === '' && !c.vacio);
      try {
        if (c.tipo === 'lista') {
          if (vacio || (Array.isArray(crudo) && !crudo.length)) { if (!c.opcional && c.minimo) throw new Falta(`Falta: ${c.nombre}.`); continue; }
          if (!Array.isArray(crudo)) throw new Falta(`${c.nombre} tiene que ser una lista.`);
          if (crudo.length > MAX_FILAS) throw new Falta(`${c.nombre}: son demasiados juntos (máximo ${MAX_FILAS}). Pedile que lo haga en partes.`);
          const filas = [];
          for (const fila of crudo) {
            // Una lista de un solo dato se puede mandar como textos sueltos.
            const obj = fila !== null && typeof fila === 'object' && !Array.isArray(fila) && (c.campos.length > 1 || c.campos[0].k in fila) ? fila : { [c.campos[0].k]: fila };
            const sub = { docs: Object.create(ctx.docs), padre: ctx.datos, accion: ctx.accion, avisos: ctx.avisos };
            filas.push(await resolverCampos(c.campos, obj, sub));
          }
          datos[c.k] = filas;
        } else if (c.tipo === 'ref' || c.tipo === 'item') {
          if (vacio && c.opcional) continue;
          if (vacio && c.tipo === 'ref') throw new Falta(`Falta: ${c.nombre}.`);
          const { doc, valor } = c.tipo === 'ref' ? await resolverRef(c, crudo, ctx.accion) : await resolverItem(c, crudo, ctx);
          ctx.docs[c.k] = doc;
          datos[c.k] = valor;
        } else {
          let v = crudo;
          if (vacio && c.k === 'precioKg' && ctx.padre) {
            const producto = ctx.docs.producto || ctx.docs.corte;
            v = await precioGuardado(ctx, producto);
            if (!v) throw new Falta(`Falta el precio por kg de ${producto?.nombre || 'un producto'}: no tiene uno guardado. Preguntáselo.`);
            ctx.avisos.add('Los precios que no me dijiste son los últimos que tenía guardados.');
          }
          const { valor, error } = revisarCampo(c, v, { hoy });
          if (error) throw new Falta(error);
          if (valor !== undefined) datos[c.k] = valor;
        }
      } catch (e) {
        if (!(e instanceof Falta)) throw e;
        errores.push(e.message);
        extra ||= e.extra;
        if (e.extra) break; // hay que elegir uno: lo demás se pregunta después
      }
      ctx.datos = ctx.padre ? { ...ctx.padre, ...datos } : datos;
    }
    if (errores.length) throw new Falta([...new Set(errores)].join(' '), extra);
    return datos;
  };

  const previoDe = async (c, ctx) => {
    let v = await valorDe(ctx, c.antes);
    if (v && c.numeros && Array.isArray(v)) v = v.map((n) => ['Domingo', ...DIAS][n]).filter(Boolean);
    if (Array.isArray(v) && c.tipo === 'lista') v = v.map((x) => nombrar(x, ['producto', 'kg', 'precioKg'])).join(' | ');
    if (v && typeof v === 'object' && !Array.isArray(v)) return null;
    return v === undefined || v === '' ? (c.tipo === 'si_no' ? false : null) : v;
  };

  /** Lo mismo que frena la pantalla, dicho antes de mostrar la tarjeta. Quien manda es la función que guarda. */
  const frenos = (id, docs, datos) => {
    if (id === 'boleta_corregir') return motivoNoEditable(docs.boleta);
    if (id === 'boleta_anular') return motivoNoAnulableBoleta(docs.boleta);
    if (id === 'boleta_borrar') return motivoNoBorrable(docs.boleta);
    if (id === 'factura_anular' && docs.factura.anulada) return 'Esa factura ya está anulada.';
    if (id === 'pantalla_boleta' && docs.boleta.anulada) return 'Esa boleta está anulada: no se muestra.';
    if (id === 'pedido_a_boleta' && docs.pedido.boletaId) return 'Ese pedido ya tiene su boleta.';
    if (id === 'cheque_entregar' && docs.cheque.fechaSalida && datos.endosadoA === docs.cheque.endosadoA) return 'Ese cheque ya está anotado como entregado.';
    if (id === 'proveedor_pagar' && docs.semana?.pagosProveedoresEstado?.boletasPagadas?.[idBoleta(docs.entrada, datos.entrada.pos)]) return 'Esa boleta ya está marcada como pagada.';
    return '';
  };

  const revisarPrecio = (corte, precio, proveedor) => {
    const ultimo = proveedor?.preciosPorCorte?.find((p) => p.corteNormalizado === normalizarNombre(corte))?.precioKg;
    return ultimo > 0 && precio > ultimo * FACTOR_PRECIO_ATIPICO ? `Revisá el precio de ${corte}: ${plata(precio)} por kg. La última vez fue ${plata(ultimo)}.` : '';
  };
  const avisosDe = async (id, docs, datos) => {
    const lista = [];
    if (['boleta_corregir', 'boleta_anular', 'boleta_borrar'].includes(id)) lista.push(avisoYaEnviada(docs.boleta));
    if (id === 'pantalla_boleta') {
      const { boleta } = docs;
      const saldo = (boleta.ajustes || []).some(esDeCuenta);
      lista.push(`En el local se va a ver${datos.leer === false ? '' : ' y escuchar'}: ${boleta.clienteNombre || 'Consumidor final'}, ${saldo && datos.conSaldo ? `a pagar ${plata(boleta.aPagar ?? boleta.total)}, con su saldo anterior` : `total ${plata(boleta.total)}`}. Fijate que sea quien está ahí.`);
      if (saldo && !datos.conSaldo) lista.push('Tiene saldo anterior: no se muestra ni se lee.');
    }
    if (id === 'mercaderia_agregar') {
      if ((docs.semana?.mercaderia || []).some((e) => e.proveedorId === datos.proveedor.id && e.dia === datos.dia)) lista.push(`Ya hay una entrada de ${datos.proveedor.nombre} el ${datos.dia}. Fijate que no sea la misma.`);
      datos.cortes.forEach((c) => lista.push(revisarPrecio(c.corte.nombre, c.precioKg, docs.proveedor)));
    }
    if (id === 'mercaderia_corregir_corte' && datos.precioKg && docs.entrada.proveedorId) lista.push(revisarPrecio(docs.corte.corte, datos.precioKg, await leerDoc('contactos', docs.entrada.proveedorId)));
    if (id === 'pesada_ingresar' && docs.pesada.proveedorId) {
      const prov = await leerDoc('contactos', docs.pesada.proveedorId);
      (datos.precios || []).forEach((p) => lista.push(revisarPrecio(p.corte, p.precioKg, prov)));
      const dichos = (datos.precios || []).map((p) => normalizarNombre(p.corte));
      const sin = [...new Set((docs.pesada.pesadas || []).map((p) => p.corte).filter(Boolean))].filter((c) => !dichos.includes(normalizarNombre(c)));
      if (sin.length) lista.push(`Entran sin precio: ${sin.join(', ')}. Se completa después en Gestión semanal.`);
    }
    return lista.filter(Boolean);
  };

  const prepararAccion = async ({ accion: id, datos_json: json, datos: directos } = {}) => {
    const accion = buscarAccion(String(id || '').trim());
    if (!accion) return { error: `No existe la acción "${id}". Buscala con ver_mapa.` };
    if (!visible(accion)) return { error: 'La persona no tiene permiso para hacer eso. Decíselo y que se lo pida a un gerente.' };
    if (accion.herramienta) return { error: `Para eso usá ${accion.herramienta}.` };
    let crudos = directos || {};
    if (typeof json === 'string' && json.trim()) {
      try { crudos = JSON.parse(json); } catch { return { error: 'datos_json no es un JSON válido.' }; }
    }
    if (!crudos || typeof crudos !== 'object' || Array.isArray(crudos)) return { error: 'datos_json tiene que ser un objeto.' };
    const conocidos = accion.campos.map((c) => c.k);
    const sobran = Object.keys(crudos).filter((k) => !conocidos.includes(k));
    if (sobran.length) return { error: `Esos datos no son de esta acción: ${sobran.join(', ')}.`, datosQueLleva: accion.campos.map(describirCampo) };
    try {
      const ctx = { docs: {}, datos: {}, accion, avisos: new Set() };
      if (accion.usaSemana) ctx.docs.semana = await FUENTES.semana();
      const datos = await resolverCampos(accion.campos, crudos, ctx);
      if (accion.algunoDe && !accion.algunoDe.some((k) => datos[k] !== undefined)) return { error: 'Falta decir qué se cambia.', datosQueLleva: accion.campos.map(describirCampo) };
      const freno = frenos(accion.id, ctx.docs, datos);
      if (freno) return { error: freno };

      const antes = {};
      for (const c of accion.campos) if (c.antes && datos[c.k] !== undefined) antes[c.k] = await previoDe(c, ctx);
      const cambian = accion.campos.filter((c) => datos[c.k] !== undefined && !['ref', 'item'].includes(c.tipo));
      if (cambian.length && cambian.every((c) => c.antes && c.tipo !== 'lista' && huella(antes[c.k]) === huella(datos[c.k]))) return { error: 'Ya está así: no hay nada para cambiar.' };

      if (accion.usaSemana) datos.semanaId = ctx.docs.semana?.id || null;
      const primero = accion.campos.map((c) => datos[c.k]).find((v) => v && (typeof v === 'string' || v.nombre || v.texto));
      const de = primero ? primero.nombre || primero.texto || primero : '';
      const avisos = [...ctx.avisos, ...await avisosDe(accion.id, ctx.docs, datos)];
      const tarjeta = { ...(accion.muestra ? { tipo: 'mostrar' } : { tipo: 'app', kind: 'arbol' }), accion: accion.id, id: idAccion(), resumen: `${accion.nombre}${de ? `: ${fechaCorta(de)}` : ''}`.slice(0, 200), datos, ...(accion.muestra ? {} : { antes, avisos }) };
      acciones.push(tarjeta);
      if (accion.muestra) return { ok: true, muestra: tarjeta.resumen, mensaje: 'Quedó a la vista con su botón para verlo o imprimirlo. No se guarda ni se confirma nada.' };
      const legible = Object.fromEntries(accion.campos.filter((c) => datos[c.k] !== undefined).map((c) => {
        const v = datos[c.k];
        const leer = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x.nombre || x.texto || Object.fromEntries(Object.entries(x).map(([k, y]) => [k, leer(y)])) : x);
        return [c.nombre, Array.isArray(v) ? v.map(leer) : leer(v)];
      }));
      return {
        ok: true, prepara: accion.nombre, datos: legible, ...(Object.keys(antes).length ? { antes } : {}), ...(avisos.length ? { avisos } : {}),
        ...(accion.irreversible ? { noSeDeshace: accion.irreversible } : {}),
        mensaje: accion.formulario ? 'Quedó una tarjeta para completar. La clave la escribe la persona ahí: no se la pidas ni la repitas. Todavía NO se guardó nada.' : `Quedó una tarjeta para confirmar. Todavía NO se guardó nada.${accion.irreversible ? ' Decile claramente que no se puede deshacer.' : ''}`,
      };
    } catch (e) {
      if (e instanceof Falta) return { error: e.message, ...(e.extra || {}) };
      throw e;
    }
  };

  return { ver_mapa: async (a) => verMapa(a), preparar_accion: prepararAccion };
};

export const DECLARACIONES_ARBOL = [
  {
    name: 'ver_mapa',
    description: 'El mapa de la app en forma de árbol: secciones → pantallas → acciones. Sin rama muestra las secciones grandes. Con el id de una sección, de una pantalla o de una acción abre solo esa parte: qué se ve, qué se puede hacer, qué datos pide y en qué colecciones están los datos. Usalo para saber dónde está algo o cómo se hace, antes de decir que no se puede.',
    parameters: { type: 'OBJECT', properties: { rama: { type: 'STRING', description: 'Id de la sección, pantalla o acción. Vacío: las secciones.' } } },
  },
  {
    name: 'preparar_accion',
    description: 'Prepara cualquier acción del mapa que no tenga su propia herramienta: corregir, anular, borrar, cargar, mover, cobrar, pagar, etc. NO guarda nada: queda una tarjeta con el antes y el después, y la persona confirma. Antes mirá con ver_mapa(rama: id de la acción) qué datos lleva. Si falta un dato o hay varios parecidos, la herramienta te lo dice: preguntáselo a la persona.',
    parameters: {
      type: 'OBJECT',
      properties: {
        accion: { type: 'STRING', description: 'Id de la acción, tal como lo da ver_mapa.' },
        datos_json: { type: 'STRING', description: 'Objeto JSON (como texto) con los datos de la acción. Ej: {"boleta":"abc123","motivo":"error de carga"}' },
      },
      required: ['accion'],
    },
  },
];
