// Cómo se guarda cada acción del árbol (src/utils/arbolApp.js) una vez que la persona la confirmó en la tarjeta.
// Las usan el asistente de la página y la app de gerentes. Cada una lee cómo está todo AHORA, revisa que lo que se
// mostró no haya cambiado y llama a la misma función que usa la pantalla. No hay reglas propias acá: si falta una, va en su módulo.
import { auth } from '../firebase/config';
import { ACCIONES, DIAS, docRecorrido, numeroDia } from '../utils/arbolApp';
import { idBoleta } from '../utils/boletas';
import { avisoYaEnviada, estaFacturada, motivoNoEditable, nuevaBoleta } from '../utils/boletasVenta';
import { aparatoParaElegir, noticiaParaElegir, ubicar, revisarDatos } from '../utils/camposAccion';
import { errorDeMensaje } from '../utils/clientesFijos';
import { faltantesParaFacturar, fiscalDeContacto, tipoFacturaSugerido } from '../utils/datosFiscales';
import { getLocalDateString } from '../utils/date';
import { armarCobro, cobrosVigentes, filasEnConflicto, listaAlDia } from '../utils/entregas';
import { CLAVE_MAPS, calcularRecorrido, ubicarDireccion } from '../utils/cargarGoogleMaps';
import { circulo, configMapa, ordenarParadas, unirBarrios } from '../utils/mapaReparto';
import { formatCurrency, formatCurrencyNoSymbol } from '../utils/money';
import { normalizarNombre } from '../utils/nombres';
import { CANALES, GANANCIA, MERCADERIA, vendedoresActivos } from '../utils/vendedores';
import { enOrdenDelRecorrido } from '../utils/recorridoReparto';
import { pendientesDe } from '../utils/pesadas';
import { filaRepartoDeId, totalesFactura } from '../components/asistente/accionesApp';
import * as agenda from './agenda';
import * as boletas from './boletas';
import * as bot from './bot';
import * as cheques from './cheques';
import * as contactos from './contactos';
import * as costos from './costos';
import * as cortes from './cortes';
import * as cuentasClientes from './cuentasClientes';
import * as deudas from './deudas';
import * as entregas from './entregas';
import * as equipo from './equipo';
import { fusionarContactos } from './fusionContactos';
import { leerDonde, leerTodos, leerUno } from './lecturas';
import * as listas from './listas';
import * as mensajes from './mensajes';
import * as miReparto from './miReparto';
import * as pantalla from './pantalla';
import * as pedidos from './pedidos';
import * as pesadas from './pesadas';
import { guardarRecorrido } from './recorridoReparto';
import * as saldos from './saldos';
import * as semana from './semana';
import * as stock from './stock';
import * as tablas from './tablas';
import * as vendedores from './vendedores';
import * as zonas from './zonas';

// ── Ayudas ──────────────────────────────────────────────────────────────────

const falta = (que) => new Error(`${que} ya no existe. No se guardó nada.`);
const cambio = (que) => new Error(`${que} cambió desde que armé esto. No se guardó nada: pedímelo de nuevo.`);

const traer = async (coleccion, ref, que) => {
  const d = await leerUno(coleccion, ref?.id);
  if (!d) throw falta(que);
  return d;
};
/** El lugar que ocupa AHORA lo que la persona vio en la tarjeta. */
const lugar = (lista, visto, que) => {
  const i = ubicar(lista || [], visto);
  if (i < 0) throw cambio(que);
  return i;
};
const sinPos = (lista, i) => lista.filter((_, k) => k !== i);
const conPos = (lista, i, nuevo) => lista.map((x, k) => (k === i ? nuevo : x));
/** Solo lo que vino: lo que no se nombró no se toca. */
const solo = (d, claves) => Object.fromEntries(claves.filter((k) => d[k] !== undefined).map((k) => [k, d[k]]));
/** Algunas funciones contestan { ok:false, motivo } en vez de fallar. */
const exigir = (r) => { if (r && r.ok === false) throw new Error(r.motivo || 'No se pudo guardar.'); return r; };
const numerosDia = (dias) => dias.map(numeroDia);
const renglonesBoleta = (lista) => lista.map((r) => ({ producto: r.producto.nombre, productoId: r.producto.id, kg: Number(r.kg), precioKg: Number(r.precioKg) }));
const ficha = async (c) => { const x = await traer('contactos', c, 'Ese cliente'); return { id: x.id, nombre: x.nombre, ficha: x }; };

/** La clave de una opción a partir del texto que se ve en la tarjeta. */
const claveDe = (opciones, visto) => Object.keys(opciones).find((k) => opciones[k] === visto);
const opcionesVendedor = (d) => ({ ...(d.mercaderia ? { mercaderia: claveDe(MERCADERIA, d.mercaderia) } : {}), ...(d.ganancia ? { ganancia: claveDe(GANANCIA, d.ganancia) } : {}) });
const vendedorDe = async (nombre) => {
  const activos = vendedoresActivos(await vendedores.leerVendedores());
  const v = activos.find((x) => normalizarNombre(x.nombre) === normalizarNombre(nombre));
  if (!v) throw new Error(`No hay un vendedor que se llame "${nombre}". Están: ${activos.map((x) => x.nombre).join(', ')}.`);
  return v.id;
};

/**
 * El segundo paso de algo que ya se guardó. Si falla no se muestra como error (un segundo toque lo cargaría dos veces):
 * la tarjeta queda cerrada y dice qué falta.
 */
const despues = async (paso, aviso) => {
  try { await paso(); return undefined; } catch (e) { console.error(e); return aviso; }
};

/** Acciones de la semana: la que se vio en la tarjeta tiene que seguir siendo la abierta. */
const conSemana = (fn, { puedeFaltar = false } = {}) => async (d) => {
  const abierta = await semana.semanaAbierta();
  if (!abierta && !puedeFaltar) throw new Error('No hay ninguna semana abierta.');
  if ((abierta?.id || null) !== (d.semanaId || null)) throw cambio('La semana abierta');
  return fn(abierta, d);
};

// ── Pesadas, pedidos, repartos ──────────────────────────────────────────────

const pesadaAbierta = async (ref) => {
  const p = await traer('pesadas', ref, 'Esa pesada');
  if (p.estado === 'ingresada') throw new Error('Esa pesada ya se ingresó a Mercadería: se corrige en Gestión semanal.');
  return p;
};
const renglonDe = async (d) => {
  const p = await traer('pedidos', d.pedido, 'Ese pedido');
  return [p.id, p.renglones[lugar(p.renglones, d.renglon, 'Ese renglón')].id];
};
const repartoDe = (d) => traer('pedidos_repartos', d.reparto, 'Ese reparto');
const idsPedidos = async (d) => {
  const lista = await Promise.all(d.pedidos.map((x) => traer('pedidos', x.pedido, `El pedido de ${x.pedido.nombre || 'ese cliente'}`)));
  return lista;
};

const DIA = {
  pesada_quitar_kg: async (d) => {
    const p = await pesadaAbierta(d.pesada);
    await pesadas.quitarKg(p.id, p.pesadas[lugar(p.pesadas, d.renglon, 'Ese renglón')]);
  },
  pesada_decir_corte: async (d) => {
    const p = await pesadaAbierta(d.pesada);
    const it = p.pesadas[lugar(p.pesadas, d.renglon, 'Ese renglón')];
    const texto = it.texto || it.corte;
    const corte = await traer('cortes', d.corte, 'Ese corte');
    await pesadas.resolverTexto(p.id, normalizarNombre(texto), { corteId: corte.id, corte: corte.nombre });
    // Igual que en Hoy: el texto queda como otro nombre del corte. Si ya es de otro, no se agrega y la pesada queda igual resuelta.
    if (normalizarNombre(texto) !== normalizarNombre(corte.nombre)) await cortes.agregarAlias(await leerTodos('cortes'), corte.id, texto);
  },
  pesada_remito: async (d) => { const p = await pesadaAbierta(d.pesada); await pesadas.guardarRemito(p.id, solo(d, ['numero', 'totalKg'])); },
  pesada_estado: async (d) => { const p = await pesadaAbierta(d.pesada); await pesadas.cambiarEstado(p.id, d.estado); },
  pesada_ingresar: conSemana(async (abierta, d) => {
    const p = await pesadaAbierta(d.pesada);
    if (p.estado === 'descartada') throw new Error('Esa pesada está descartada. Primero hay que reabrirla.');
    if (!(p.pesadas || []).length) throw new Error('Esa pesada no tiene kilos cargados.');
    const sinCorte = pendientesDe(p.pesadas);
    if (sinCorte.length) throw new Error(`Falta decir qué corte es: ${sinCorte.map((x) => x.texto).join(', ')}.`);
    const dicho = new Map((d.precios || []).map((x) => [normalizarNombre(x.corte), x.precioKg]));
    const nombres = [...new Set(p.pesadas.map((it) => it.corte))];
    const ajeno = (d.precios || []).find((x) => !nombres.some((n) => normalizarNombre(n) === normalizarNombre(x.corte)));
    if (ajeno) throw new Error(`En esa pesada no hay ${ajeno.corte}.`);
    const entrada = pesadas.entradaDesdePesada(p, p.pesadas, Object.fromEntries(nombres.map((n) => [n, dicho.get(normalizarNombre(n))])));
    await semana.agregarMercaderia(abierta, entrada);
    return { aviso: await despues(() => pesadas.marcarIngresada(p.id, entrada.id, abierta?.id || null), 'Entró a Mercadería, pero la pesada no quedó marcada como ingresada. No la ingreses de nuevo.') };
  }, { puedeFaltar: true }),
  pesada_reingreso: async (d) => {
    const p = await traer('pesadas', d.pesada, 'Esa pesada');
    if (p.estado !== 'ingresada') throw new Error('Esa pesada no está ingresada.');
    const s = p.semanaId ? await leerUno('gestion_semanal', p.semanaId) : await semana.semanaAbierta();
    if ((s?.mercaderia || []).some((e) => e.id === p.mercaderiaId)) throw new Error('Su entrada sigue en Mercadería. Si está mal, primero hay que borrarla de ahí.');
    await pesadas.habilitarReingreso(p.id);
  },
  pesada_borrar: async (d) => {
    const p = await pesadaAbierta(d.pesada);
    if ((p.pesadas || []).length) throw new Error('Tiene kilos cargados: se puede descartar, pero no borrar.');
    await pesadas.eliminarPesadaVacia(p.id);
  },

  tarea_crear: (d) => agenda.agregarTarea(d.fecha, { texto: d.texto, hora: d.hora || null, alarma: d.alarma ?? null }),
  tarea_hecha: async (d) => { const t = await traer('agenda', d.tarea, 'Esa tarea'); await agenda.alternarHecha(t.id, d.hecha); },
  tarea_alarma: async (d) => {
    const t = await traer('agenda', d.tarea, 'Esa tarea');
    if (d.alarma && !t.hora) throw new Error('Esa tarea no tiene hora: sin hora no puede sonar.');
    await agenda.alternarAlarma(t.id, d.alarma);
  },
  tarea_posponer: async (d) => { const t = await traer('agenda', d.tarea, 'Esa tarea'); await agenda.posponer(t.id, d.minutos); },
  tarea_mover: async (d) => { const t = await traer('agenda', d.tarea, 'Esa tarea'); await agenda.moverAFecha(t.id, d.fecha); },
  tarea_borrar: async (d) => { const t = await traer('agenda', d.tarea, 'Esa tarea'); await agenda.eliminarTarea(t.id); },

  pedido_agregar_renglon: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await pedidos.agregarRenglon(p.id, d.texto); },
  pedido_corregir_renglon: async (d) => pedidos.corregirRenglon(...await renglonDe(d), d.texto),
  pedido_quitar_renglon: async (d) => pedidos.quitarRenglon(...await renglonDe(d)),
  pedido_tildar: async (d) => pedidos.marcarRenglon(...await renglonDe(d), d.hecha),
  pedido_tildar_todo: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await pedidos.armarTodo(p.id, d.hecha); },
  pedido_pesar: async (d) => pedidos.pesarRenglon(...await renglonDe(d), String(d.kg).replace('.', ',')),
  pedido_completar_kilos: async (d) => {
    const p = await traer('pedidos', d.pedido, 'Ese pedido');
    const pesos = d.kilos.map((k) => ({ id: p.renglones[lugar(p.renglones, k.renglon, 'Un renglón')].id, kg: String(k.kg).replace('.', ',') }));
    if (new Set(pesos.map((x) => x.id)).size !== pesos.length) throw new Error('Hay un renglón repetido. No se guardó nada: pedímelo de nuevo.');
    await pedidos.pesarRenglones(p.id, pesos);
  },
  pedido_entregado: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await pedidos.marcarEntregado(p.id, d.entregado); },
  pedido_confirmar: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await pedidos.confirmarPedido(p.id); },
  pedido_visto: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await pedidos.marcarVisto(p.id); },
  pedido_renombrar: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await pedidos.renombrarPedido(p.id, d.cliente); },
  pedido_borrar: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await pedidos.eliminarPedido(p.id); },
  pedido_a_reparto: async (d) => {
    const r = await repartoDe(d);
    const lista = await idsPedidos(d);
    const otro = lista.find((p) => p.fecha !== r.fecha);
    if (otro) throw new Error(`El pedido de ${otro.cliente} es de otro día que el reparto.`);
    await pedidos.asignarPedidosAReparto(lista.map((p) => p.id), r.id);
  },
  pedido_sacar_reparto: async (d) => pedidos.asignarPedidosAReparto((await idsPedidos(d)).map((p) => p.id), null),
  pedido_a_boleta: async (d) => {
    const p = await traer('pedidos', d.pedido, 'Ese pedido');
    const { boletaId, aviso } = await boletas.boletaDePedido({ pedido: p, cliente: await ficha(d.cliente), renglones: renglonesBoleta(d.renglones) });
    return { boletaId, aviso };
  },
  reparto_dia_descripcion: async (d) => { const r = await repartoDe(d); await pedidos.cambiarDescripcion(r.id, d.descripcion); },
  reparto_dia_borrar: async (d) => {
    const r = await repartoDe(d);
    await pedidos.borrarReparto(r.id, (await leerDonde('pedidos', 'repartoId', r.id)).map((p) => p.id));
  },
  reparto_dia_a_lista: async (d) => {
    const r = await repartoDe(d);
    if (r.listaMiRepartoId && await leerUno('repartos', r.listaMiRepartoId)) throw new Error('La lista de ese reparto ya está armada en Mi Reparto.');
    const [delReparto, fichas] = await Promise.all([leerDonde('pedidos', 'repartoId', r.id), leerTodos('contactos')]);
    const fichaDe = (p) => fichas.find((c) => c.id === p.clienteId) || contactos.buscarContactoExacto(fichas, String(p.cliente || '').split(' · ')[0]);
    const recorrido = await guardarRecorrido({ repartoId: r.id, pedidos: delReparto, fichaDe }).catch((e) => { console.error('No se armó el recorrido:', e); return null; });
    const id = await miReparto.armarListaMiReparto({ reparto: r, fecha: r.fecha, clientes: miReparto.clientesDeLista(enOrdenDelRecorrido(delReparto, recorrido), fichaDe) });
    const mal = await despues(() => pedidos.marcarListaArmada(r.id, id), 'La lista se armó, pero el reparto no quedó marcado. No la armes de nuevo.');
    if (mal) return { aviso: mal };
    const sinBoleta = delReparto.filter((p) => !p.boletaId).length;
    return sinBoleta ? { aviso: `${sinBoleta === 1 ? 'Quedó afuera 1 pedido que no tiene' : `Quedaron afuera ${sinBoleta} pedidos que no tienen`} boleta.` } : undefined;
  },
  mensaje_a_pedido: async (d) => {
    const m = await traer('pedidos_mensajes', d.mensaje, 'Ese mensaje');
    if (m.pedidoId) throw new Error('Ese mensaje ya se pasó a pedido.');
    const id = await pedidos.crearPedido(getLocalDateString(), {
      cliente: m.cliente, clienteId: m.clienteId || null, origen: m.origen || 'whatsapp', renglones: d.renglones.map((r) => r.texto), notas: 'Respuesta de WhatsApp', confirmado: true,
    });
    return { aviso: await despues(() => mensajes.marcarProcesado(m.id, id), 'El pedido se cargó, pero el mensaje sigue como sin revisar.') };
  },
  mensaje_descartar: async (d) => {
    const lista = await Promise.all(d.mensajes.map((x) => traer('pedidos_mensajes', x.mensaje, 'Uno de los mensajes')));
    await mensajes.descartarVarios(lista.map((m) => m.id));
  },
  pago_recibido: async (d) => { const p = await traer('pagos_recibidos', d.pago, 'Ese pago'); await mensajes.cambiarEstadoPago(p.id, d.estado); },
};

// ── Zonas, recorridos y bot ─────────────────────────────────────────────────

const leerUniones = async () => (await leerUno('pedidos_recorridos', 'uniones'))?.dias || {};
const leerRecorrido = async (dia) => {
  const id = docRecorrido(dia, await leerUniones());
  return { id, dia: Number(id.slice(7)), paradas: (await leerUno('pedidos_recorridos', id))?.paradas || [] };
};
const grabarRecorrido = (r, paradas) => zonas.escribirRecorrido(r.id, { paradas, dia: r.dia });
const dosDias = (a, b) => { if (a === b) throw new Error('Son el mismo día.'); };

const ubicar1 = async (direccion) => {
  if (!CLAVE_MAPS) throw new Error('El mapa de Google todavía no está conectado en esta página.');
  const punto = await ubicarDireccion(direccion).catch((e) => { console.error(e); throw new Error('Google no contestó. Probá de nuevo en un rato.'); });
  if (!punto) throw new Error(`No encontré "${direccion}" en el mapa. Agregale la localidad.`);
  return punto;
};

// ── Reparto en la calle, cámara y pantalla del negocio ───────────────────────

const miMail = () => (auth.currentUser?.email || '').toLowerCase();

const CALLE = {
  pantalla_voz: (d) => pantalla.ajustarPantalla({ ...(d.volumen !== undefined ? { volumen: d.volumen / 100 } : {}), ...(d.hablar !== undefined ? { vozPublicidad: d.hablar } : {}), ...solo(d, ['cadaMin']) }),
  pantalla_precios: (d) => pantalla.ajustarPantalla({ precios: d.precios.map((p, i) => ({ id: `p${i}`, nombre: p.nombre, precio: p.precio })), parte_precios: true }),
  pantalla_parte: (d) => pantalla.ajustarPantalla({ [`parte_${d.parte}`]: d.mostrar }),
  pantalla_noticia: async (d) => {
    const [hoy, sacadas] = await Promise.all([leerUno('pantalla_publicidad', 'hoy'), leerUno('pantalla_publicidad', 'ocultas')]);
    const lista = (hoy?.noticias?.items || []).map(noticiaParaElegir);
    const { id } = lista[lugar(lista, d.noticia, 'Esa noticia')];
    const otras = (sacadas?.ids || []).filter((x) => x !== id);
    await pantalla.guardarNoticiasSacadas(d.mostrar ? otras : [...otras, id]);
  },
  entrega_informar: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await entregas.informarEntrega(p.id, d.estado, miMail(), d.nota); },
  cobro_anotar: async (d) => { const p = await traer('pedidos', d.pedido, 'Ese pedido'); await entregas.informarCobro(p.id, armarCobro({ monto: d.monto, medio: d.medio, por: miMail() })); },
  cobro_anular: async (d) => {
    const p = await traer('pedidos', d.pedido, 'Ese pedido');
    const cobro = p.cobros[lugar(p.cobros, d.cobro, 'Ese cobro')];
    if (!cobrosVigentes(p).some((c) => c.id === cobro.id)) throw new Error('Ese cobro ya está anulado.');
    await entregas.anularCobro(p.id, cobro, miMail());
  },
  cobros_a_lista: async (d) => {
    const r = await repartoDe(d);
    const [lista] = await leerDonde('repartos', 'repartoPedidosId', r.id);
    if (!lista) throw new Error('Ese reparto todavía no tiene su lista en Mi Reparto. Primero hay que armarla.');
    const suyos = await leerDonde('pedidos', 'repartoId', r.id);
    const conflictos = filasEnConflicto(lista.clientes || [], suyos).map((c) => c.clientName);
    const aviso = conflictos.length ? `No coincide con lo cargado a mano, y no se tocó: ${conflictos.join(', ')}. Revisalo vos.` : undefined;
    if (listaAlDia(lista.clientes || [], suyos)) throw new Error(aviso || 'La lista ya tiene todos los cobros del chofer.');
    await entregas.pasarCobrosALista(lista.id, suyos);
    return { aviso };
  },
  stock_contar: async (d) => {
    const c = await traer('cortes', d.corte, 'Ese corte');
    await stock.contarStock({ corte: c.nombre, corteId: c.id, kg: d.kg, fecha: getLocalDateString(), nota: d.nota, por: miMail(), nombre: auth.currentUser?.displayName || '' });
  },
  pantalla_boleta: async (d) => {
    const b = await traer('boletas_venta', d.boleta, 'Esa boleta');
    if (b.anulada) throw new Error('Esa boleta está anulada.');
    await pantalla.mostrarBoleta(b, { leer: d.leer !== false, conSaldo: d.conSaldo === true });
  },
};

const MAPA = {
  zona_cambiar: async (d) => {
    const z = await traer('pedidos_zonas', d.zona, 'Esa zona');
    await zonas.cambiarZona(z.id, { ...solo(d, ['nombre', 'activa']), ...(d.dias ? { dias: numerosDia(d.dias) } : {}) });
  },
  zona_borrar: async (d) => { const z = await traer('pedidos_zonas', d.zona, 'Esa zona'); await zonas.borrarZona(z.id); },
  dias_localidades: async (d) => {
    const actual = (await leerUno('pedidos_config', 'zonas_reparto'))?.dias || {};
    await zonas.guardarDias({ ...actual, [numeroDia(d.dia)]: d.localidades });
  },
  recorrido_agregar: async (d) => {
    const { ficha: c } = await ficha(d.cliente);
    const punto = c.contacto?.ubicacion;
    if (!Number.isFinite(punto?.lat) || !Number.isFinite(punto?.lng)) throw new Error(`${c.nombre} no tiene la dirección ubicada en el mapa. Se ubica desde Zonas y recorridos.`);
    const r = await leerRecorrido(d.dia);
    if (r.paradas.some((p) => p.id === c.id)) throw new Error(`${c.nombre} ya está en el recorrido del ${d.dia}.`);
    await grabarRecorrido(r, [...r.paradas, { id: c.id, tipo: 'cliente', nombre: c.nombre, detalle: c.contacto?.direccion || '', lat: punto.lat, lng: punto.lng }]);
  },
  recorrido_quitar: async (d) => { const r = await leerRecorrido(d.dia); await grabarRecorrido(r, sinPos(r.paradas, lugar(r.paradas, d.parada, 'Esa parada'))); },
  recorrido_ordenar: async (d) => {
    const r = await leerRecorrido(d.dia);
    const primero = [...new Set(d.orden.map((o) => lugar(r.paradas, o.parada, 'Una de las paradas')))];
    await grabarRecorrido(r, [...primero.map((i) => r.paradas[i]), ...r.paradas.filter((_, i) => !primero.includes(i))]);
  },
  recorrido_mejor_orden: async (d) => {
    const r = await leerRecorrido(d.dia);
    if (r.paradas.length < 2) throw new Error(`El ${d.dia} tiene menos de dos paradas: no hay nada para ordenar.`);
    const { deposito } = configMapa(await leerUno('pedidos_config', 'mapa_reparto'));
    if (!deposito) throw new Error('Falta ubicar en el mapa de dónde sale el reparto. Se ubica solo al abrir Zonas y recorridos.');
    const deGoogle = CLAVE_MAPS && r.paradas.length <= 25 ? await calcularRecorrido(deposito, r.paradas, { optimizar: true }).catch((e) => { console.error(e); return null; }) : null;
    await grabarRecorrido(r, deGoogle ? deGoogle.orden.map((i) => r.paradas[i]) : ordenarParadas(deposito, r.paradas));
    return { aviso: deGoogle ? `Son unos ${Math.round(deGoogle.km)} km.` : 'Lo ordené por cercanía, sin las calles de Google.' };
  },
  zona_crear: async (d) => {
    const mas = { nombre: d.nombre, dias: d.dias ? numerosDia(d.dias) : [] };
    if (d.barrios?.length) {
      const { default: todos } = await import('../data/barriosCaba.json');
      const elegidos = d.barrios.map(({ barrio }) => {
        const b = todos.features.find((x) => normalizarNombre(x.properties.nombre) === normalizarNombre(barrio));
        if (!b) throw new Error(`No conozco el barrio "${barrio}" de Capital. Para otros lugares, decí un punto y cuántos kilómetros alrededor.`);
        return b;
      });
      await zonas.crearZona({ ...mas, poligono: JSON.stringify(unirBarrios(elegidos)), barrios: elegidos.map((b) => b.properties.nombre) });
      return undefined;
    }
    if (!d.centro || !d.km) throw new Error('Falta decir los barrios, o un lugar y cuántos kilómetros alrededor.');
    const punto = await ubicar1(d.centro);
    await zonas.crearZona({ ...mas, poligono: JSON.stringify(circulo(punto, d.km)) });
    return { aviso: `El centro quedó en: ${punto.texto}` };
  },
  contacto_ubicar: async (d) => {
    const c = await traer('contactos', d.contacto, 'Ese contacto');
    const direccion = d.direccion || c.contacto?.direccion;
    if (!direccion) throw new Error(`${c.nombre} no tiene dirección cargada.`);
    const punto = await ubicar1(direccion);
    await editarContacto(c.id, { ...(d.direccion ? { direccion: d.direccion } : {}), ubicacion: { lat: punto.lat, lng: punto.lng, verificada: false } });
    return { aviso: `Quedó en: ${punto.texto}. Si no es ahí, corregí la dirección y pedímelo de nuevo.` };
  },
  recorrido_vaciar: async (d) => grabarRecorrido(await leerRecorrido(d.dia), []),
  recorrido_unir: async (d) => { dosDias(d.dia, d.con); await zonas.unirDias(await leerUniones(), numeroDia(d.dia), numeroDia(d.con)); },
  recorrido_separar: async (d) => {
    const mapa = await leerUniones();
    if (mapa[numeroDia(d.dia)] === undefined) throw new Error(`El ${d.dia} no está unido a otro día.`);
    await zonas.separarDia(mapa, numeroDia(d.dia));
  },
  recorrido_copiar: async (d) => { dosDias(d.origen, d.destino); await zonas.copiarRecorrido(await leerUniones(), numeroDia(d.origen), numeroDia(d.destino)); },
  mapa_ajustes: (d) => zonas.guardarMapa(solo(d, ['horaSalida', 'horaCorte', 'minutosParada', 'maxParadas'])),

  bot_precio: async (d) => { const c = await traer('cortes', d.corte, 'Ese corte'); await bot.guardarPrecio(c.id, { corte: c.nombre, precioKg: d.precioKg, disponible: d.disponible }); },
  bot_quitar_precio: async (d) => { const p = await leerUno('pedidos_precios', d.corte.id); if (!p) throw new Error('El bot no tiene precio para ese corte.'); await bot.quitarPrecio(p.id); },
  bot_ocultar: async (d) => { const c = await traer('cortes', d.corte, 'Ese corte'); await bot.ocultarCorte(c.id, c.nombre, d.oculto); },
  promo_crear: (d) => bot.guardarPromocion(solo(d, ['titulo', 'descripcion', 'desde', 'hasta'])),
  promo_cambiar: async (d) => { const p = await traer('pedidos_promociones', d.promocion, 'Esa promoción'); await bot.guardarPromocion({ ...p, ...solo(d, ['titulo', 'descripcion', 'desde', 'hasta']) }, p.id); },
  promo_activar: async (d) => { const p = await traer('pedidos_promociones', d.promocion, 'Esa promoción'); await bot.activarPromocion(p.id, d.activa); },
  promo_borrar: async (d) => { const p = await traer('pedidos_promociones', d.promocion, 'Esa promoción'); await bot.quitarPromocion(p.id); },
  faq_crear: (d) => bot.guardarFaq(solo(d, ['tema', 'respuesta'])),
  faq_cambiar: async (d) => { const f = await traer('pedidos_faq', d.pregunta, 'Esa pregunta'); await bot.guardarFaq({ ...f, ...solo(d, ['tema', 'respuesta']) }, f.id); },
  faq_activar: async (d) => { const f = await traer('pedidos_faq', d.pregunta, 'Esa pregunta'); await bot.activarFaq(f.id, d.activa); },
  faq_borrar: async (d) => { const f = await traer('pedidos_faq', d.pregunta, 'Esa pregunta'); await bot.quitarFaq(f.id); },
  bot_pagina: (d) => bot.guardarPagina(solo(d, ['enlaceChat', 'recomendarCuenta', 'minimoPresupuestoKg'])),
  fijos_envio: async (d) => {
    const mal = d.mensaje !== undefined && errorDeMensaje(d.mensaje);
    if (mal) throw new Error(mal);
    await bot.guardarEnvioFijos(solo(d, ['activo', 'mensaje']));
  },
  fijo_guardar: async (d) => {
    const { id, ficha: c } = await ficha(d.cliente);
    if (!d.dias && !c.fijo?.dias?.length) throw new Error('Falta decir qué días se le reparte (martes, viernes o los dos).');
    await contactos.guardarFijo(id, { ...(d.dias ? { dias: numerosDia(d.dias) } : {}), activo: d.activo, ...(d.activo ? { baja: false } : {}), ...solo(d, ['saludo', 'pausadoHasta']) });
  },
  fijo_quitar: async (d) => { const { id, ficha: c } = await ficha(d.cliente); if (!c.fijo) throw new Error(`${c.nombre} no está entre los fijos.`); await contactos.quitarFijo(id); },
};

// ── Mi Reparto ──────────────────────────────────────────────────────────────

const filaDe = async (d) => {
  const l = await traer('repartos', d.lista, 'Esa lista');
  const clientes = l.clientes || l.clients || [];
  return { l, clientes, i: d.fila ? lugar(clientes, d.fila, 'Ese cliente de la lista') : -1 };
};
const cambiarFila = async (d, fn) => { const { l, clientes, i } = await filaDe(d); await miReparto.guardarLista(l.id, { clientes: conPos(clientes, i, fn(clientes[i])) }); };

const REPARTO = {
  lista_crear: async (d) => {
    const clientes = d.clientes.map((c) => miReparto.clienteNuevo({ clientName: c.nombre, billAmount: c.monto }));
    await miReparto.agregarReparto({ date: d.fecha, clientes, total: clientes.reduce((s, c) => s + c.billAmount, 0), cantidad: clientes.length });
  },
  lista_agregar_cliente: async (d) => { const { l, clientes } = await filaDe(d); await miReparto.guardarLista(l.id, { clientes: [...clientes, miReparto.clienteNuevo({ clientName: d.nombre, billAmount: d.monto })] }); },
  lista_corregir_cliente: (d) => cambiarFila(d, (f) => {
    const nueva = d.monto !== undefined ? miReparto.conMonto(f, d.monto) : f;
    return d.nombre !== undefined ? { ...nueva, clientName: d.nombre } : nueva;
  }),
  lista_cobrar: (d) => cambiarFila(d, (f) => {
    if (d.cobrado > (Number(f.billAmount) || 0)) throw new Error(`Es más de lo que tenía que pagar (${formatCurrency(f.billAmount)}).`);
    return miReparto.conCobro(f, d.cobrado);
  }),
  lista_quitar_cliente: async (d) => {
    const { l, clientes, i } = await filaDe(d);
    if (clientes.length === 1) throw new Error('Es el único cliente: en ese caso se borra la lista entera.');
    await miReparto.guardarLista(l.id, { clientes: sinPos(clientes, i) });
  },
  lista_fecha: async (d) => { const { l, clientes } = await filaDe(d); await miReparto.guardarLista(l.id, { clientes, date: d.fecha }); },
  lista_borrar: async (d) => { const { l } = await filaDe(d); await miReparto.eliminarReparto(l.id); },
};

// ── Ventas ──────────────────────────────────────────────────────────────────

const boletaDe = (d) => traer('boletas_venta', d.boleta, 'Esa boleta');
const tablaDe = (d) => traer('tablas_precios', d.tabla, 'Esa tabla');

const VENTAS = {
  boleta_corregir: async (d) => {
    const b = await boletaDe(d);
    const mal = motivoNoEditable(b);
    if (mal) throw new Error(mal);
    if (!d.renglones && !(b.renglones || []).length) throw new Error('Esa boleta tiene solo el monto. Primero hay que cargarle los kilos.');
    const cliente = d.cliente ? await ficha(d.cliente) : { id: b.clienteId || null, nombre: b.clienteNombre };
    await boletas.editarBoleta(b.id, nuevaBoleta({ cliente, fecha: d.fecha || b.fecha, renglones: d.renglones ? renglonesBoleta(d.renglones) : b.renglones, ajustes: b.ajustes || [] }));
    return { boletaId: b.id, aviso: avisoYaEnviada(b) || undefined };
  },
  boleta_kilos: async (d) => {
    const cliente = await ficha(d.cliente);
    const guardada = await leerUno('boletas_venta', d.boleta.id);
    const repartoId = /^reparto_([^_]+)_/.exec(d.boleta.id)?.[1];
    const base = guardada || filaRepartoDeId(d.boleta.id, repartoId ? await leerUno('repartos', repartoId) : null, cliente);
    if (!base) throw falta('Esa boleta');
    if (estaFacturada(base) || base.anulada) throw new Error('Esa boleta ya está facturada o anulada.');
    if ((base.renglones || []).length) throw new Error('Esa boleta ya tiene kilos: se puede corregir.');
    const datos = nuevaBoleta({ cliente, fecha: base.fecha, renglones: renglonesBoleta(d.renglones) });
    await boletas.cargarKilos(d.boleta.id, base.repartoId ? { ...datos, origen: 'reparto', repartoId: base.repartoId, itemRepartoId: base.itemRepartoId } : datos);
    return { boletaId: d.boleta.id };
  },
  costo_corte: async (d) => { const c = await traer('cortes', d.corte, 'Ese corte'); await costos.guardarCosto({ clave: c.id, nombre: c.nombre, precioKg: d.precioKg, desde: d.desde }); },
  boleta_venta: async (d) => {
    const b = await boletaDe(d);
    await boletas.corregirVenta(b.id, { ...(d.vendedor ? { vendedorId: await vendedorDe(d.vendedor) } : {}), ...(d.canal ? { canal: claveDe(CANALES, d.canal) } : {}) });
  },
  boleta_anular: async (d) => boletas.anularBoleta((await boletaDe(d)).id, d.motivo),
  boleta_borrar: async (d) => boletas.borrarBoleta((await boletaDe(d)).id),
  boleta_al_chat: async (d) => {
    const b = await boletaDe(d);
    if (b.anulada) throw new Error('Esa boleta está anulada.');
    const { cuentas, enviado } = await equipo.consultarChat(b.id);
    if (!cuentas.length) throw new Error(`${b.clienteNombre} todavía no tiene cuenta en la página de La Trinidad.`);
    await equipo.mandarAlChat(b.id, { reenviar: !!enviado });
    return { boletaId: b.id, aviso: enviado ? 'Ya se le había mandado antes: ahora lo tiene dos veces.' : undefined };
  },
  factura_manual: async (d) => {
    const { ficha: c } = await ficha(d.cliente);
    const faltan = faltantesParaFacturar(c);
    if (faltan.length) throw new Error(`A ${c.nombre} le falta ${faltan.join(' y ')} en la ficha. Cargalo y volvé a pedírmelo.`);
    const tipo = tipoFacturaSugerido(fiscalDeContacto(c).condicionIVA);
    const calculo = totalesFactura(d.renglones.map((r) => ({ codigo: '', descripcion: r.producto.nombre, cantidad: String(r.kg), precioUnit: String(r.precioKg), unidad: 'kg' })), d.ivaPct);
    const { id, numero } = await boletas.emitirFacturaManual({
      clienteId: c.id, clienteNombre: c.nombre, tipo, ivaPct: d.ivaPct, items: calculo.items, subtotal: calculo.subtotal, total: calculo.total, fecha: new Date().toISOString(),
    });
    // La factura ya salió: si no se puede anotar en el registro, no se avisa como error (un segundo toque haría otra).
    await boletas.registrarActividad('factura_emitida', `${tipo} · ${c.nombre} · $ ${calculo.total} (desde el asistente)`, id).catch(console.error);
    return { numero, tipo };
  },
  factura_anular: async (d) => {
    const { numero } = await boletas.anularFactura({ factura: await traer('facturacion_facturas', d.factura, 'Esa factura'), motivo: d.motivo });
    return { aviso: `Nota de crédito N° ${numero}.` };
  },
  precio_cliente: async (d) => { const c = await ficha(d.cliente); const p = await traer('cortes', d.producto, 'Ese producto'); await contactos.guardarPrecioKg(c.id, p.id, d.precioKg, p.nombre); },
  precio_cliente_quitar: async (d) => {
    const { id, ficha: c } = await ficha(d.cliente);
    if (!c.precios?.[d.producto.id]) throw new Error(`${c.nombre} no tiene precio para ${d.producto.nombre}.`);
    await contactos.guardarPrecioKg(id, d.producto.id, 0);
  },
  producto_crear: async (d) => { await cortes.agregarProducto(await leerTodos('cortes'), { descripcion: d.nombre, categoria: d.categoria || '' }); },
  producto_codigo: async (d) => {
    const todos = await leerTodos('cortes');
    const otro = todos.find((c) => c.id !== d.producto.id && Number(c.codigoFacturacion) === d.codigo);
    if (otro) throw new Error(`El código ${d.codigo} ya es de ${otro.nombre}.`);
    if (!todos.some((c) => c.id === d.producto.id)) throw falta('Ese producto');
    await cortes.ponerCodigo(d.producto.id, d.codigo);
  },
  producto_unir: async (d) => {
    const todos = await leerTodos('cortes');
    const [a, b] = [d.repetido, d.queda].map((x) => todos.find((c) => c.id === x.id));
    if (!a || !b) throw falta('Uno de los productos');
    if (a.id === b.id) throw new Error('Son el mismo producto.');
    await cortes.aplicarOrden(todos, [{ id: a.id, accion: 'unir', destinoId: b.id, codigoDestino: b.codigoFacturacion ?? a.codigoFacturacion }]);
  },

  tabla_crear: (d) => tablas.crearTabla(d.nombre),
  tabla_renombrar: async (d) => tablas.renombrarTabla((await tablaDe(d)).id, d.nombre),
  tabla_columna_agregar: async (d) => tablas.agregarColumna(await tablaDe(d), d.columna),
  tabla_columna_renombrar: async (d) => { const t = await tablaDe(d); await tablas.renombrarColumna(t, lugar(t.columnas, d.columna, 'Esa columna'), d.nombre); },
  tabla_columna_borrar: async (d) => {
    const t = await tablaDe(d);
    if (t.columnas.length <= 1) throw new Error('Es la única columna: no se puede borrar.');
    await tablas.eliminarColumna(t, lugar(t.columnas, d.columna, 'Esa columna'));
  },
  tabla_fila_agregar: async (d) => {
    const t = await tablaDe(d);
    if ((d.valores || []).length > t.columnas.length) throw new Error(`La tabla tiene ${t.columnas.length} columnas.`);
    await tablas.agregarFila(t, (d.valores || []).map((v) => v.valor));
  },
  tabla_fila_borrar: async (d) => {
    const t = await tablaDe(d);
    if (t.filas.length <= 1) throw new Error('Es la única fila: no se puede borrar.');
    await tablas.eliminarFila(t, lugar(t.filas, d.fila, 'Esa fila'));
  },
  tabla_mover_fila: async (d) => { const t = await tablaDe(d); await tablas.reordenarFilas(t, lugar(t.filas, d.fila, 'Esa fila'), Math.min(d.posicion, t.filas.length) - 1); },
  tabla_mover_columna: async (d) => { const t = await tablaDe(d); await tablas.reordenarColumnas(t, lugar(t.columnas, d.columna, 'Esa columna'), Math.min(d.posicion, t.columnas.length) - 1); },
  tabla_celda: async (d) => { const t = await tablaDe(d); await tablas.actualizarCelda(t, lugar(t.filas, d.fila, 'Esa fila'), lugar(t.columnas, d.columna, 'Esa columna'), d.valor); },
  tabla_borrar: async (d) => tablas.eliminarTabla((await tablaDe(d)).id),
};

// ── Personas ────────────────────────────────────────────────────────────────

const contactoDe = (d) => traer('contactos', d.contacto, 'Ese contacto');
const editarContacto = async (id, datos) => exigir(await contactos.actualizarContacto(await leerTodos('contactos'), id, datos));
const personaDe = (d) => traer('equipo', d.persona, 'Esa persona');
const cambiarPersona = async (d, cambios) => { await equipo.actualizarPersona({ mail: (await personaDe(d)).id, ...cambios }); };

const PERSONAS = {
  contacto_corregir: async (d) => editarContacto((await contactoDe(d)).id, solo(d, ['nombre', 'telefono', 'direccion', 'notas'])),
  contacto_fiscal: async (d) => { const { id, ficha: c } = await ficha(d.cliente); await editarContacto(id, { fiscal: { ...fiscalDeContacto(c), ...solo(d, ['tipoDoc', 'nroDoc', 'condicionIVA', 'domicilioFiscal', 'email']) } }); },
  contacto_roles: async (d) => {
    if (!d.cliente && !d.proveedor) throw new Error('Tiene que ser cliente, proveedor o los dos.');
    await editarContacto((await contactoDe(d)).id, { roles: { cliente: d.cliente, proveedor: d.proveedor } });
  },
  contacto_alias: async (d) => {
    const c = await contactoDe(d);
    const dueno = contactos.buscarContactoExacto(await leerTodos('contactos'), d.alias);
    if (dueno) throw new Error(dueno.id === c.id ? 'Ya se lo reconoce con ese nombre.' : `"${d.alias}" ya es de ${dueno.nombre}.`);
    await editarContacto(c.id, { alias: [...(c.alias || []), d.alias] });
  },
  contacto_etiqueta: async (d) => {
    const c = await contactoDe(d);
    const otras = (c.etiquetas || []).filter((e) => normalizarNombre(e) !== normalizarNombre(d.etiqueta));
    if (!d.poner && otras.length === (c.etiquetas || []).length) throw new Error(`${c.nombre} no tiene esa etiqueta.`);
    await editarContacto(c.id, { etiquetas: d.poner ? [...otras, d.etiqueta] : otras });
  },
  etiqueta_crear: (d) => contactos.crearEtiqueta(d.nombre),
  contacto_archivar: async (d) => contactos.archivarContacto((await contactoDe(d)).id),
  contacto_reactivar: async (d) => contactos.reactivarContacto((await contactoDe(d)).id),
  contacto_fusionar: async (d) => {
    const todos = await leerTodos('contactos');
    const [origen, destino] = [d.repetido, d.queda].map((x) => todos.find((c) => c.id === x.id));
    exigir(await fusionarContactos(origen, destino, d.nombre || destino?.nombre, todos));
  },
  vendedor_crear: async (d) => { await vendedores.crearVendedor({ nombre: d.nombre, ...opcionesVendedor(d) }); },
  vendedor_cambiar: async (d) => vendedores.cambiarVendedor(await vendedorDe(d.vendedor), { ...solo(d, ['nombre']), ...opcionesVendedor(d) }),
  vendedor_quitar: async (d) => vendedores.quitarVendedor(await vendedorDe(d.vendedor)),
  cliente_vendedor: async (d) => vendedores.ponerVendedor([(await ficha(d.cliente)).id], await vendedorDe(d.vendedor)),
  cliente_canal: async (d) => vendedores.ponerCanal([(await ficha(d.cliente)).id], claveDe(CANALES, d.canal)),
  grupo_crear: (d) => contactos.crearGrupo(solo(d, ['nombre', 'tipo', 'descripcion'])),
  grupo_cambiar: async (d) => contactos.cambiarGrupo((await traer('pedidos_grupos', d.grupo, 'Ese grupo')).id, solo(d, ['nombre', 'descripcion'])),
  grupo_cliente: async (d) => {
    const g = await traer('pedidos_grupos', d.grupo, 'Ese grupo');
    const c = await ficha(d.cliente);
    const otros = (g.miembros || []).filter((id) => id !== c.id);
    await contactos.cambiarGrupo(g.id, { miembros: d.poner ? [...otros, c.id] : otros });
  },
  grupo_borrar: async (d) => contactos.borrarGrupo((await traer('pedidos_grupos', d.grupo, 'Ese grupo')).id),

  cuenta_vincular: async (d) => { const c = await ficha(d.cliente); await cuentasClientes.actualizarCuenta({ uid: d.cuenta.id, accion: 'vincular', clienteId: c.id, comprobado: true }); },
  cuenta_desvincular: async (d) => { await cuentasClientes.actualizarCuenta({ uid: d.cuenta.id, accion: 'desvincular' }); },
  cuenta_bloquear: async (d) => { await cuentasClientes.actualizarCuenta({ uid: d.cuenta.id, accion: d.bloqueada ? 'bloquear' : 'desbloquear' }); },
  cuenta_pedir_mail: async (d) => { await cuentasClientes.ajustesDeCuentas({ validarMail: d.pedir }); },

  equipo_crear: async (d, { clave }) => {
    if (!d.usuario || !d.permisos?.length || !clave) throw new Error('Falta completar el usuario, la clave o qué va a hacer.');
    const conHorario = d.desde && d.hasta;
    await equipo.crearPersona({ ...solo(d, ['usuario', 'nombre', 'permisos']), clave, horario: conHorario ? { desde: d.desde, hasta: d.hasta, dias: numerosDia(d.dias) } : null });
  },
  equipo_clave: async (d, { clave }) => {
    if (!clave) throw new Error('Falta la clave nueva.');
    await cambiarPersona(d, { clave });
  },
  equipo_cerrar_aparato: async (d) => {
    const { id } = await personaDe(d);
    const abiertos = []; // lo mismo que mostró el servidor (functions/src/accionesArbol.js, `aparatos`)
    let cursor = null;
    do {
      const r = await equipo.listarAparatos({ mail: id, estado: 'abierto', cursor });
      abiertos.push(...r.items.map(aparatoParaElegir)); cursor = r.siguiente;
    } while (cursor && abiertos.length < 100);
    await equipo.cerrarAparato({ id: abiertos[lugar(abiertos, d.aparato, 'Ese aparato')].id });
  },
  equipo_permisos: (d) => cambiarPersona(d, { permisos: d.permisos }),
  equipo_horario: (d) => cambiarPersona(d, { horario: { desde: d.desde, hasta: d.hasta, dias: numerosDia(d.dias) } }),
  equipo_sin_horario: (d) => cambiarPersona(d, { horario: null }),
  equipo_bloquear: (d) => cambiarPersona(d, { activo: d.activo }),
  equipo_nombre: (d) => cambiarPersona(d, { nombre: d.nombre }),
  inicio_restaurar: () => equipo.restaurarInicio(),
};

// ── Semana y balance ────────────────────────────────────────────────────────

const enSemana = (campo, k, que, fn) => conSemana((s, d) => fn(s, lugar(s[campo], d[k], que), d));
const recordarPrecios = async (entrada, lista) => {
  // El último precio es solo una sugerencia para la próxima vez: si no se puede anotar, la mercadería ya quedó bien.
  if (entrada.proveedorId) await despues(async () => contactos.actualizarPreciosProveedor(await leerTodos('contactos'), entrada.proveedorId, lista), '');
};
const boletaDeCuenta = (fn) => enSemana('clientesCuenta', 'cliente', 'Ese cliente', (s, i, d) => {
  const c = s.clientesCuenta[i];
  return fn(s, i, c, lugar(c.boletas, d.boleta, 'Esa boleta'), d);
});

const SEMANA = {
  mercaderia_agregar: conSemana(async (s, d) => {
    const { id, nombre } = await ficha(d.proveedor);
    const lista = d.cortes.map((c) => ({ corte: c.corte.nombre, kg: c.kg, precioKg: c.precioKg }));
    await semana.agregarMercaderia(s, { dia: d.dia, proveedor: nombre, proveedorId: id, cortes: lista });
    await recordarPrecios({ proveedorId: id }, lista);
  }, { puedeFaltar: true }),
  mercaderia_corregir_corte: enSemana('mercaderia', 'entrada', 'Esa entrada', async (s, i, d) => {
    const e = s.mercaderia[i];
    const k = lugar(e.cortes, d.corte, 'Ese corte');
    const nuevo = { ...e.cortes[k], ...solo(d, ['kg', 'precioKg']) };
    await semana.actualizarMercaderia(s, i, { cortes: conPos(e.cortes, k, nuevo) });
    if (d.precioKg) await recordarPrecios(e, [nuevo]);
  }),
  mercaderia_dia: enSemana('mercaderia', 'entrada', 'Esa entrada', (s, i, d) => semana.actualizarMercaderia(s, i, { dia: d.dia })),
  mercaderia_borrar_corte: enSemana('mercaderia', 'entrada', 'Esa entrada', (s, i, d) => semana.eliminarCorteDeMercaderia(s, i, lugar(s.mercaderia[i].cortes, d.corte, 'Ese corte'))),
  mercaderia_borrar: enSemana('mercaderia', 'entrada', 'Esa entrada', (s, i) => semana.eliminarMercaderia(s, i)),
  embutidos_agregar: conSemana((s, d) => semana.agregarEmbutidos(s, { dia: d.dia, embutidos: d.embutidos }), { puedeFaltar: true }),
  embutidos_corregir: enSemana('embutidos', 'entrada', 'Esa entrada', (s, i, d) => {
    const lista = s.embutidos[i].embutidos;
    const k = lugar(lista, d.embutido, 'Ese embutido');
    return semana.actualizarEmbutidos(s, i, { embutidos: conPos(lista, k, { ...lista[k], ...solo(d, ['kg', 'precioKg']) }) });
  }),
  embutidos_borrar: enSemana('embutidos', 'entrada', 'Esa entrada', (s, i) => semana.eliminarEmbutidos(s, i)),

  corte_crear: async (d) => { const r = await cortes.crearCorte(await leerTodos('cortes'), d.nombre, d.categoria || ''); return r.creado ? undefined : { aviso: 'Ese corte ya existía: quedó activo.' }; },
  corte_renombrar: async (d) => { exigir(await cortes.renombrarCorte(await leerTodos('cortes'), d.corte.id, d.nombre)); },
  corte_categoria: async (d) => cortes.cambiarCategoria((await traer('cortes', d.corte, 'Ese corte')).id, d.categoria),
  corte_alias: async (d) => { exigir(await cortes.agregarAlias(await leerTodos('cortes'), d.corte.id, d.alias)); },
  corte_archivar: async (d) => cortes.archivarCorte((await traer('cortes', d.corte, 'Ese corte')).id),
  corte_reactivar: async (d) => cortes.reactivarCorte((await traer('cortes', d.corte, 'Ese corte')).id),

  empleado_sueldo: conSemana((s, d) => {
    const ya = (s?.empleados || []).find((e) => normalizarNombre(e.nombre) === normalizarNombre(d.nombre));
    return semana.gestionarEmpleado(s, { ...(ya || { nombre: d.nombre, diasTrabajados: DIAS }), sueldoSemanal: d.sueldo });
  }, { puedeFaltar: true }),
  empleado_dias: enSemana('empleados', 'empleado', 'Ese empleado', (s, i, d) => semana.gestionarEmpleado(s, { ...s.empleados[i], diasTrabajados: d.dias })),
  adelanto_agregar: conSemana((s, d) => semana.agregarAdelanto(s, { empleado: d.empleado, dia: d.dia, monto: d.monto, descripcion: d.descripcion || '' }), { puedeFaltar: true }),
  adelanto_borrar: enSemana('adelantos', 'adelanto', 'Ese adelanto', (s, i) => semana.eliminarAdelanto(s, i)),
  gasto_borrar: enSemana('gastos', 'gasto', 'Ese gasto', (s, i) => semana.eliminarGasto(s, i)),

  cuenta_agregar: conSemana((s, d) => {
    const ya = (s?.clientesCuenta || []).find((c) => normalizarNombre(c.nombre) === normalizarNombre(d.cliente));
    return semana.agregarBoletaCliente(s, ya?.nombre || d.cliente, { dia: d.dia, monto: d.monto });
  }, { puedeFaltar: true }),
  cuenta_corregir: boletaDeCuenta((s, i, c, k, d) => semana.actualizarCliente(s, i, { ...c, boletas: conPos(c.boletas, k, { ...c.boletas[k], ...solo(d, ['monto', 'dia']) }) })),
  cuenta_renombrar: enSemana('clientesCuenta', 'cliente', 'Ese cliente', (s, i, d) => semana.actualizarCliente(s, i, { ...s.clientesCuenta[i], nombre: d.nombre })),
  cuenta_borrar_boleta: boletaDeCuenta((s, i, c, k) => semana.eliminarBoletaCliente(s, c.nombre, k)),
  cuenta_borrar: enSemana('clientesCuenta', 'cliente', 'Ese cliente', (s, i) => semana.eliminarCliente(s, i)),

  dinero_disponible: conSemana((s, d) => semana.guardarDineroDisponible(s, solo(d, ['efectivo', 'transferencia', 'cheques'])), { puedeFaltar: true }),
  proveedor_pagar: enSemana('mercaderia', 'entrada', 'Esa boleta', async (s, i, d) => { await semana.pagarBoletaProveedor(s, i, solo(d, ['efectivo', 'transferencia', 'cheques'])); }),
  proveedor_marcar_pagada: enSemana('mercaderia', 'entrada', 'Esa boleta', (s, i, d) => {
    if (!!s.pagosProveedoresEstado?.boletasPagadas?.[idBoleta(s.mercaderia[i], i)] === d.pagada) throw new Error(d.pagada ? 'Ya estaba marcada como pagada.' : 'No estaba marcada como pagada.');
    return semana.marcarBoletasPagadas(s, [i], d.pagada);
  }),
  proveedor_pago_borrar: enSemana('pagosProveedores', 'pago', 'Ese pago', (s, i) => semana.eliminarPagoProveedor(s, i)),

  semana_cerrar: conSemana(async (s) => { await semana.cerrarYAbrirSemana(s); }),
  semana_nueva: async () => { if (await semana.semanaAbierta()) throw new Error('Ya hay una semana abierta.'); await semana.crearNuevaSemana(); },
  balance_ganancia: async (d) => {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error('Tenés que iniciar sesión.');
    await semana.guardarConfiguracionesUsuario(uid, {
      ...(d.mercaderia !== undefined ? { gananciaDefectoMercaderia: d.mercaderia } : {}), ...(d.embutidos !== undefined ? { gananciaDefectoEmbutidos: d.embutidos } : {}),
    });
  },
};

// ── Plata y cuentas ─────────────────────────────────────────────────────────

const SECCIONES = ['boletas', 'ventas', 'plataFavor', 'efectivo', 'cheques', 'transferencias', 'deudas'];
const CON_FECHA = ['boletas', 'ventas', 'plataFavor', 'deudas'];
/** Los montos se guardan escritos como en la pantalla ("1.500,00"), que es como los vuelve a leer. */
const movimiento = (m, fecha) => {
  const amount = formatCurrencyNoSymbol(m.monto);
  if (m.seccion === 'cheques') { if (!m.numero) throw new Error('Falta el número del cheque.'); return { id: m.numero, amount }; }
  return CON_FECHA.includes(m.seccion) ? { date: m.fecha || fecha, amount } : { amount };
};
const seccionesDe = (s) => Object.fromEntries(SECCIONES.map((k) => [k, s[k] || []]));
const guardarSaldo = (s, secciones) => saldos.editarSaldo(s.id, { ...s, ...secciones, ...saldos.calcularSaldo(secciones) });
const saldoDe = (d) => traer('clientBalances', d.saldo, 'Ese saldo');
const cuentaDe = (d) => traer('TransferenciasClientes', d.cuenta, 'Esa cuenta');
const guardarCuenta = (c, cambios) => { const l = { transferencias: c.transferencias || [], boletas: c.boletas || [], ...cambios }; return saldos.editarTransferencia(c.id, { ...l, ...saldos.calcularTransferencia(l) }); };
const filaTransferencia = (t) => ({ descripcion: t.descripcion || '', monto: formatCurrencyNoSymbol(t.monto) });
const filaBoleta = (b) => ({ fecha: b.fecha || getLocalDateString(), descripcion: b.descripcion || '', monto: formatCurrencyNoSymbol(b.monto) });
const chequeDe = (d) => traer('libroCheques', d.cheque, 'Ese cheque');
const provDe = (d) => traer('proveedores', d.proveedor, 'Ese proveedor');

const PLATA = {
  saldo_crear: async (d) => {
    const { id, nombre } = await ficha(d.proveedor);
    const secciones = seccionesDe({});
    d.movimientos.forEach((m) => { secciones[m.seccion] = [...secciones[m.seccion], movimiento(m, d.fecha)]; });
    await saldos.crearSaldo({ clientName: nombre, contactoId: id, date: d.fecha, ...secciones, ...saldos.calcularSaldo(secciones) });
  },
  saldo_agregar: async (d) => { const s = await saldoDe(d); const l = seccionesDe(s); await guardarSaldo(s, { ...l, [d.seccion]: [...l[d.seccion], movimiento(d, getLocalDateString())] }); },
  ...Object.fromEntries(SECCIONES.map((k) => [`saldo_quitar_${k.toLowerCase()}`, async (d) => {
    const s = await saldoDe(d); const l = seccionesDe(s);
    await guardarSaldo(s, { ...l, [k]: sinPos(l[k], lugar(l[k], d.movimiento, 'Ese movimiento')) });
  }])),
  saldo_borrar: async (d) => saldos.eliminarSaldo((await saldoDe(d)).id),

  transferencia_crear: async (d) => {
    const l = { transferencias: (d.transferencias || []).map(filaTransferencia), boletas: (d.boletas || []).map(filaBoleta) };
    if (!l.transferencias.length && !l.boletas.length) throw new Error('Falta al menos una transferencia o una boleta.');
    await saldos.crearTransferencia({ nombreCliente: d.cliente, ...l, ...saldos.calcularTransferencia(l) });
  },
  transferencia_agregar: async (d) => {
    const c = await cuentaDe(d);
    await guardarCuenta(c, d.que === 'boleta' ? { boletas: [...(c.boletas || []), filaBoleta(d)] } : { transferencias: [...(c.transferencias || []), filaTransferencia(d)] });
  },
  transferencia_quitar: async (d) => { const c = await cuentaDe(d); await guardarCuenta(c, { transferencias: sinPos(c.transferencias, lugar(c.transferencias, d.transferencia, 'Esa transferencia')) }); },
  transferencia_quitar_boleta: async (d) => { const c = await cuentaDe(d); await guardarCuenta(c, { boletas: sinPos(c.boletas, lugar(c.boletas, d.boleta, 'Esa boleta')) }); },
  transferencia_borrar: async (d) => saldos.eliminarTransferencia((await cuentaDe(d)).id),

  deuda_persona_crear: async (d) => {
    const ya = (await leerTodos('deudaPersonas')).find((p) => normalizarNombre(p.nombre) === normalizarNombre(d.nombre));
    if (ya) throw new Error(`${ya.nombre} ya está en Deudas.`);
    await deudas.agregarPersona(d.nombre);
  },
  deuda_movimiento_borrar: async (d) => deudas.eliminarMovimiento((await traer('deudaMovimientos', d.movimiento, 'Ese movimiento')).id),
  deuda_persona_borrar: async (d) => deudas.eliminarPersona((await traer('deudaPersonas', d.persona, 'Esa persona')).id),

  cheque_varios: async (d) => {
    const { items, error } = cheques.numerosConsecutivos(d.primero, d.cantidad);
    if (error) throw new Error(error);
    await cheques.agregarChequesJuntos({
      fechaEntrada: d.fechaEntrada, librador: d.librador, banco: d.banco || '', fechaCheque: d.fechaCheque || '', importe: d.importe, fechaSalida: '', endosadoA: '',
    }, items, (await cheques.ultimoNumeroCheque()) + 1);
  },
  cheque_corregir: async (d) => cheques.editarCheque((await chequeDe(d)).id, solo(d, ['librador', 'banco', 'nroCheque', 'importe', 'fechaCheque', 'fechaEntrada', 'fechaSalida', 'endosadoA'])),
  cheque_entregar: async (d) => cheques.editarCheque((await chequeDe(d)).id, solo(d, ['endosadoA', 'fechaSalida'])),
  cheque_borrar: async (d) => cheques.eliminarCheque((await chequeDe(d)).id),

  cotizacion_crear: async (d) => {
    const p = await provDe(d);
    await listas.crearLista({ proveedorId: p.id, proveedorNombre: p.nombre, nombrePrónelis: d.paquete, fecha: d.fecha, productos: d.productos, notas: d.notas || '' });
  },
  cotizacion_precio: async (d) => {
    const l = await traer('listasPrecios', d.lista, 'Esa lista');
    const i = lugar(l.productos, d.producto, 'Ese producto');
    await listas.actualizarLista(l.id, { productos: conPos(l.productos, i, { ...l.productos[i], precio: d.precio }) });
  },
  cotizacion_borrar: async (d) => listas.eliminarLista((await traer('listasPrecios', d.lista, 'Esa lista')).id),
  paquete_crear: (d) => listas.crearPronelis(d.nombre, d.productos),
  paquete_cambiar: async (d) => {
    const p = await traer('pronelis', d.paquete, 'Ese paquete');
    if (d.productos && !d.productos.length) throw new Error('El paquete no puede quedar vacío.');
    await listas.actualizarPronelis(p.id, d.nombre || p.nombre, d.productos || p.productos || []);
  },
  paquete_borrar: async (d) => listas.eliminarPronelis((await traer('pronelis', d.paquete, 'Ese paquete')).id),
  proveedor_lista_crear: (d) => listas.crearProveedor(d.nombre, d.contacto || ''),
  proveedor_lista_cambiar: async (d) => { const p = await provDe(d); await listas.actualizarProveedor(p.id, d.nombre ?? p.nombre, d.contacto ?? p.contacto ?? ''); },
  proveedor_lista_borrar: async (d) => listas.eliminarProveedor((await provDe(d)).id),
};

export const EJECUTORES = { ...DIA, ...CALLE, ...MAPA, ...REPARTO, ...VENTAS, ...PERSONAS, ...SEMANA, ...PLATA };

/** Guarda una acción confirmada. `secreto`: lo que se escribe solo en la tarjeta y no viaja en `datos` ({ clave }). Devuelve lo que haya que mostrar: { boletaId?, numero?, tipo?, aviso? }. Tira con un mensaje entendible si no se pudo. */
export const ejecutarAccion = async (id, datos, secreto = {}) => {
  const accion = ACCIONES.find((a) => a.id === id);
  if (!accion || !EJECUTORES[id]) throw new Error('No sé hacer eso.');
  revisarDatos(accion, datos, { hoy: getLocalDateString() });
  const r = await EJECUTORES[id](datos, secreto);
  // Lo que devuelve la base (ids sueltos) no le sirve a nadie: solo se pasa lo que la tarjeta muestra.
  return Object.fromEntries(['boletaId', 'numero', 'tipo', 'aviso'].filter((k) => r?.[k] !== undefined).map((k) => [k, r[k]]));
};

// ── Las acciones con herramienta propia (proponer_*) ────────────────────────
// Su tarjeta valida en components/asistente/accionesApp.js y guarda con esto: las mismas funciones que las pantallas.
export const GUARDAR = {
  buscarPesadaAbierta: async ({ fecha, proveedorId, proveedor }) => (await leerDonde('pesadas', 'fecha', fecha)).filter((p) => (p.estado || 'abierta') === 'abierta')
    .find((p) => (proveedorId && p.proveedorId === proveedorId) || (!proveedorId && p.proveedor === proveedor)) || null,
  crearPesada: pesadas.crearPesadaDoc, armarItem: pesadas.armarItemPesada, agregarItems: pesadas.agregarItemsPesada,
  crearBoleta: boletas.crearBoletaDeVenta, emitirFactura: boletas.emitirFacturaBoletas,
  crearPedido: ({ fecha, ...pedido }) => pedidos.crearPedido(fecha, { ...pedido, origen: 'asistente' }),
  leerPedido: (id) => leerUno('pedidos', id),
  repartosDelDia: (fecha) => leerDonde('pedidos_repartos', 'fecha', fecha),
  crearReparto: ({ fecha, numero, descripcion }) => pedidos.crearReparto(fecha, [{ numero: numero - 1 }], descripcion),
  asignarPedidos: (repartoId, ids) => pedidos.asignarPedidosAReparto(ids, repartoId),
  existePersona: async (id) => !!await leerUno('deudaPersonas', id),
  agregarMovimiento: deudas.agregarMovimiento,
  guardarContacto: async ({ nombre, roles, telefono }) => {
    const todos = await leerTodos('contactos');
    const r = await contactos.crearContacto(todos, nombre, roles);
    if (telefono) await contactos.actualizarContacto(todos, r.id, { telefono });
    return r;
  },
  agregarGasto: async (gasto) => semana.agregarGasto(await semana.semanaAbierta(), gasto),
  ultimoNumero: cheques.ultimoNumeroCheque, agregarCheque: cheques.agregarCheque,
};
