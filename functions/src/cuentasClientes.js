// Cuentas de clientes de la página de La Trinidad.
//
// Reglas que no se rompen:
//  - El cliente NUNCA toca la base: todo pasa por estas funciones, que usan permisos de servidor.
//  - Qué cliente es (`clienteId`) sale siempre de su cuenta (`clientes_cuentas/{uid}`), jamás de lo que mande la página.
//  - Una cuenta recién registrada está "pendiente": ve su chat (como cualquier visitante) pero ningún dato.
//    Solo un gerente la vincula a la ficha de un cliente (`clienteCuentaActualizar`).
//  - Las listas se piden de a páginas, con buscador y filtros. Primero los totales; el detalle, solo cuando se pide.
//  - A los clientes se les devuelven solo los campos de cada lista (nada interno: notas, costos, etiquetas, teléfonos).
import { logger } from 'firebase-functions';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { getAuth } from 'firebase-admin/auth';
import { AggregateField, FieldPath, FieldValue } from 'firebase-admin/firestore';
import { ahoraAR, responder } from './cerebro.js';
import { REGION } from './config.js';
import { cargarCatalogo, db } from './datos.js';
import { ultimosPedidosDe } from './clientes.js';
import { ultimoPedidoDe } from './compartido/pedidosBot.js';
import { normalizarTelefonoAR } from './compartido/whatsapp.js';
import { exigirGerente, exigirPermiso, permisosDe } from './equipo.js';
import { llm } from './llmBot.js';
import { AVISO_WHATSAPP, pedidoParaHoy } from './registroWeb.js';

export const ESTADOS = ['pendiente', 'vinculada', 'bloqueada'];
export const POR_PAGINA = 10;
export const MAX_POR_PAGINA = 25;
const MAX_REVISADOS = 300; // con buscador, cuántos documentos se miran como máximo por pedido de página
const MAX_HISTORIAL = 20;
const MAX_POR_HORA = 40;
const MAX_ANOTADOS_POR_DIA = 10;

// ───────────────────────── Lógica pura (se prueba sola) ─────────────────────────

const limpiar = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Datos que carga el cliente al registrarse. Tira HttpsError si falta algo o no sirve. */
export const leerRegistro = (datos) => {
  const nombre = limpiar(datos?.nombre, 60);
  const local = limpiar(datos?.local, 80);
  const direccion = limpiar(datos?.direccion, 120);
  const telefono = limpiar(datos?.telefono, 25);
  const digitos = telefono.replace(/\D/g, '');
  if (nombre.length < 2) throw new HttpsError('invalid-argument', 'Escribí tu nombre.');
  if (local.length < 2) throw new HttpsError('invalid-argument', 'Escribí el nombre de tu local.');
  if (direccion.length < 5) throw new HttpsError('invalid-argument', 'Escribí la dirección de tu local.');
  if (!/^[\d\s()+-]{8,25}$/.test(telefono) || digitos.length < 8 || digitos.length > 15) {
    throw new HttpsError('invalid-argument', 'Escribí un teléfono válido, con característica.');
  }
  return { nombre, local, direccion, telefono };
};

const textosDe = (p) => (p.renglones || []).map((r) => (typeof r === 'string' ? r : r?.texto)).filter(Boolean);

/** En `pedidos` también hay avisos internos ("⚠ Quiere hablar con una persona", presupuestos, descartados): no son pedidos. */
export const esPedidoReal = (p) => !p.etiqueta && textosDe(p).length > 0 && !textosDe(p).some((t) => t.startsWith('⚠'));

/** En qué está el pedido. La entrega la confirma el chofer en `entrega.estado`, sin cambiar el `estado` del pedido. */
export const estadoDePedido = (p) => {
  if (p.estado === 'entregado' || p.entrega?.estado === 'entregado') return 'entregado';
  if (p.entrega?.estado === 'no-entregado') return 'no-entregado';
  return p.estado === 'armado' ? 'armado' : 'pendiente';
};

/** ¿Se puede preguntar por dónde viene? Solo el día del reparto, si está en uno y todavía no se entregó. */
export const seSigue = (p, hoy) => esPedidoReal(p) && !!p.repartoId && p.fecha === hoy && ['pendiente', 'armado'].includes(estadoDePedido(p));

const MINUTOS_EN_VIVO = 5;
/**
 * La camioneta para el cliente: solo el punto (redondeado a unos 100 metros) y la hora. Nunca quién maneja ni el recorrido.
 * null si no está en vivo. `ubicacion` es chofer_ubicaciones/{repartoId} (ver README-OPERARIOS-CHOFERES.md).
 */
export const ubicacionParaCliente = (ubicacion, ahora) => {
  const ts = ubicacion?.ts?.toMillis?.();
  if (!ubicacion?.activo || !ts || ahora - ts > MINUTOS_EN_VIVO * 60_000) return null;
  const [lat, lng] = [ubicacion.lat, ubicacion.lng].map((n) => Math.round(n * 1000) / 1000);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, hora: new Date(ts).toISOString() };
};

/** Lo que puede ver el cliente de un pedido suyo, o null si es un aviso interno. Sin notas, teléfonos ni nada interno. */
export const pedidoParaCliente = (id, p, hoy = null) => (esPedidoReal(p) ? {
  id,
  fecha: p.fecha || '',
  estado: estadoDePedido(p),
  renglones: textosDe(p).slice(0, 60),
  ...(hoy && seSigue(p, hoy) ? { seSigue: true } : {}),
} : null);

/** Lo que puede ver el cliente de una boleta suya (el comprobante). Sin factura interna, costos ni quién la cargó. */
export const boletaParaCliente = (id, b) => ({
  id,
  fecha: b.fecha || '',
  total: Number(b.total) || 0,
  aPagar: Number.isFinite(Number(b.aPagar)) && b.aPagar !== null && b.aPagar !== undefined ? Number(b.aPagar) : null,
  anulada: !!b.anulada,
  renglones: (b.renglones || []).filter((r) => Number(r.kg) > 0).map((r) => ({
    producto: String(r.producto || ''), kg: Number(r.kg), precioKg: Number(r.precioKg) || 0,
    subtotal: Number(r.subtotal ?? r.kg * r.precioKg) || 0,
  })),
  ajustes: (b.ajustes || []).map((a) => ({ tipo: String(a.tipo || ''), motivo: String(a.motivo || ''), monto: Number(a.monto) || 0 })),
});

/** ¿Este texto aparece en el pedido? (buscador del cliente). */
export const coincidePedido = (p, buscar) => {
  const t = limpiar(buscar, 60).toLowerCase();
  return !t || `${p.fecha} ${p.renglones.join(' ')}`.toLowerCase().includes(t);
};
export const coincideBoleta = (b, buscar) => {
  const t = limpiar(buscar, 60).toLowerCase();
  return !t || `${b.fecha} ${b.total} ${b.renglones.map((r) => r.producto).join(' ')}`.toLowerCase().includes(t);
};

const cursorLeer = (c) => {
  if (!c) return null;
  const [fecha, id] = String(c).split('|');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '') || !id || id.length > 80 || id.includes('/')) throw new HttpsError('invalid-argument', 'Página no válida.');
  return [fecha, id];
};
const cursorArmar = (fecha, id) => `${fecha}|${id}`;
const tope = (n) => Math.min(MAX_POR_PAGINA, Math.max(1, Math.floor(Number(n)) || POR_PAGINA));
const fechaValida = (f) => (/^\d{4}-\d{2}-\d{2}$/.test(String(f || '')) ? String(f) : null);

/**
 * Una página de documentos del cliente, de la más nueva a la más vieja.
 * Con buscador se miran hasta MAX_REVISADOS documentos para juntar una página de coincidencias.
 * Devuelve { items, siguiente }: `siguiente` es null cuando no hay más.
 */
export const paginar = async ({ coleccion, clienteId, filtros = {}, cursor, limite, buscar, armar, coincide, leer }) => {
  const pagina = tope(limite);
  const lote = buscar ? 50 : pagina + 1;
  const items = []; // se junta una de más para saber si hay otra página
  let desde = cursorLeer(cursor);
  let revisados = 0;
  let agotado = false;
  let ultimoRevisado = null;
  while (items.length <= pagina && revisados < MAX_REVISADOS && !agotado) {
    const docs = await leer({ coleccion, clienteId, filtros, desde, lote });
    if (docs.length < lote) agotado = true;
    for (const d of docs) {
      revisados += 1;
      ultimoRevisado = [d.data.fecha, d.id];
      const item = armar(d.id, d.data);
      if (item && coincide(item, buscar)) items.push(item);
      if (items.length > pagina) break;
    }
    desde = ultimoRevisado;
  }
  const hayMas = items.length > pagina;
  const devueltos = items.slice(0, pagina);
  if (hayMas) {
    const u = devueltos[devueltos.length - 1];
    return { items: devueltos, siguiente: cursorArmar(u.fecha, u.id) };
  }
  // No se juntó una página más: o se terminó la lista, o se cortó la búsqueda por el tope y se sigue desde donde quedó.
  return { items: devueltos, siguiente: !agotado && ultimoRevisado ? cursorArmar(ultimoRevisado[0], ultimoRevisado[1]) : null };
};

// ───────────────────────── Acceso a la base ─────────────────────────

const refCuenta = (uid) => db.collection('clientes_cuentas').doc(uid);

// Interruptor "pedir que confirmen el mail" (lo maneja un gerente en Cuentas de clientes). Apagado si nunca se tocó.
// Apagado no abre nada: una cuenta nueva sigue sin ver datos hasta que un gerente la vincula.
const refAjustes = db.collection('clientes_ajustes').doc('ingreso');
const pideMail = async () => (await refAjustes.get()).data()?.validarMail === true;

/** Quién es: debe tener sesión, no ser anónimo y ser de este sitio (no del equipo con clave de empleado). */
export const identidad = (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Ingresá para continuar.');
  const { email, firebase } = request.auth.token;
  if (firebase?.sign_in_provider === 'anonymous' || !email) throw new HttpsError('permission-denied', 'Ingresá con tu cuenta de Google o con tu mail.');
  return { uid: request.auth.uid, email: String(email).toLowerCase(), verificado: request.auth.token.email_verified === true };
};

/** La cuenta del cliente, o HttpsError si no existe. Con `vinculada`, además exige que ya esté vinculada y sin bloqueo. */
const cuentaDe = async (uid, { vinculada = false } = {}) => {
  const snap = await refCuenta(uid).get();
  if (!snap.exists) throw new HttpsError('failed-precondition', 'Primero completá tu registro.');
  const c = snap.data();
  if (c.estado === 'bloqueada') throw new HttpsError('permission-denied', 'Tu cuenta está bloqueada. Escribinos por WhatsApp.');
  if (vinculada && (c.estado !== 'vinculada' || !c.clienteId)) {
    throw new HttpsError('permission-denied', 'Tu cuenta todavía no está vinculada a un cliente. Te avisamos cuando la verifiquemos.');
  }
  return c;
};

/** Lectura de una página: pedidos o boletas de un cliente, de la más nueva a la más vieja. */
const leerPagina = async ({ coleccion, clienteId, filtros, desde, lote }) => {
  let q = db.collection(coleccion).where('clienteId', '==', clienteId);
  if (filtros.desde) q = q.where('fecha', '>=', filtros.desde);
  if (filtros.hasta) q = q.where('fecha', '<=', filtros.hasta);
  q = q.orderBy('fecha', 'desc').orderBy(FieldPath.documentId(), 'desc');
  if (desde) q = q.startAfter(desde[0], desde[1]);
  return (await q.limit(lote).get()).docs.map((d) => ({ id: d.id, data: d.data() }));
};

const filtrosDe = (data) => ({
  desde: fechaValida(data?.desde),
  hasta: fechaValida(data?.hasta),
});

const limitar = async (clave, maximo) => {
  const ref = db.collection('pedidos_limites').doc(clave);
  return db.runTransaction(async (tx) => {
    const n = ((await tx.get(ref)).data()?.n || 0) + 1;
    if (n > maximo) return true;
    tx.set(ref, { n, updatedAt: FieldValue.serverTimestamp() });
    return false;
  });
};

// ───────────────────────── Funciones del cliente ─────────────────────────

export const clienteRegistrar = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid, email, verificado } = identidad(request);
  const datos = leerRegistro(request.data);
  if (!verificado && await pideMail()) throw new HttpsError('failed-precondition', 'Primero confirmá tu mail.');
  if (await limitar(`cuenta_${uid}_${new Date().toISOString().slice(0, 13)}`, 10)) {
    throw new HttpsError('resource-exhausted', 'Probaste muchas veces. Esperá un rato.');
  }
  const ref = refCuenta(uid);
  await db.runTransaction(async (tx) => {
    const previa = await tx.get(ref);
    if (previa.exists) {
      // Ya registrada: solo se cambian los datos de contacto; el estado y la ficha los maneja un gerente.
      tx.update(ref, { ...datos, email, emailVerificado: verificado, updatedAt: FieldValue.serverTimestamp() });
    } else {
      tx.set(ref, {
        ...datos, email, emailVerificado: verificado, estado: 'pendiente', clienteId: null,
        creada: new Date().toISOString(), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      });
    }
  });
  return { ok: true };
});

/** Totales de entrada: pedidos en curso y lo comprado este mes. El detalle se pide aparte, de a páginas. */
const resumenDe = async (clienteId) => {
  const hoy = ahoraAR(new Date()).fecha;
  const mes = `${hoy.slice(0, 8)}01`;
  const boletas = db.collection('boletas_venta').where('clienteId', '==', clienteId);
  const sumar = (q) => q.where('fecha', '>=', mes).aggregate({ cantidad: AggregateField.count(), total: AggregateField.sum('total') }).get().then((r) => r.data());
  const [enCurso, todas, anuladas] = await Promise.all([
    db.collection('pedidos').where('clienteId', '==', clienteId).where('estado', 'in', ['pendiente', 'armado'])
      .select('renglones', 'etiqueta', 'estado', 'entrega').limit(50).get(),
    sumar(boletas),
    sumar(boletas.where('anulada', '==', true)), // las anuladas no suman (muchas boletas no tienen el campo: por eso se restan)
  ]);
  return {
    pedidosEnCurso: enCurso.docs.filter((d) => esPedidoReal(d.data()) && ['pendiente', 'armado'].includes(estadoDePedido(d.data()))).length,
    comprobantesDelMes: todas.cantidad - anuladas.cantidad,
    compradoDelMes: (Number(todas.total) || 0) - (Number(anuladas.total) || 0),
  };
};

export const clienteMiCuenta = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid, verificado } = identidad(request);
  // Clientes y equipo entran por la misma puerta. A quien es del equipo se le dice solo eso, y la página lo manda a lo suyo.
  if (await permisosDe(request, { sinRegistrar: true }).then(() => true, () => false)) return { registrada: false, equipo: true };
  const snap = await refCuenta(uid).get();
  // Prendido el interruptor, a las cuentas que todavía no confirmó un gerente se les pide el mail antes de seguir.
  if (!verificado && (!snap.exists || snap.data().estado === 'pendiente') && await pideMail()) return { registrada: snap.exists, faltaMail: true };
  if (!snap.exists) return { registrada: false };
  const c = snap.data();
  if (verificado && !c.emailVerificado) await refCuenta(uid).update({ emailVerificado: true });
  const base = { registrada: true, estado: c.estado, nombre: c.nombre, local: c.local, direccion: c.direccion, telefono: c.telefono, emailVerificado: verificado };
  if (c.estado === 'bloqueada') return { registrada: true, estado: 'bloqueada', local: c.local };
  const conversacion = (await db.collection('pedidos_conversaciones').doc(`cuenta_${uid}`).get()).data();
  const historial = (conversacion?.historial || []).map((m) => ({ de: m.de, texto: m.texto, en: m.en, ...(m.comprobanteId ? { comprobanteId: m.comprobanteId } : {}) }));
  const chat = { historial, chatEstado: conversacion?.estado || 'menu' };
  if (c.estado !== 'vinculada' || !c.clienteId) return { ...base, ...chat };
  const ficha = (await db.collection('contactos').doc(c.clienteId).get()).data() || {};
  return { ...base, cliente: ficha.nombre || c.local, resumen: await resumenDe(c.clienteId), ...chat };
});

export const clientePedidos = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid } = identidad(request);
  const cuenta = await cuentaDe(uid, { vinculada: true });
  const { cursor, limite, buscar } = request.data || {};
  // El estado que ve el cliente sale de dos campos (pedido y entrega): se filtra acá, no en la consulta.
  const estado = ['pendiente', 'armado', 'entregado', 'no-entregado'].includes(request.data?.estado) ? request.data.estado : null;
  const hoy = ahoraAR(new Date()).fecha;
  return paginar({
    coleccion: 'pedidos', clienteId: cuenta.clienteId, filtros: filtrosDe(request.data), cursor, limite, buscar: buscar || estado,
    armar: (id, p) => pedidoParaCliente(id, p, hoy), coincide: (p) => (!estado || p.estado === estado) && coincidePedido(p, buscar), leer: leerPagina,
  });
});

/** Por dónde viene un pedido suyo. Se deja de ver apenas se entrega. */
export const clienteSeguimiento = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid } = identidad(request);
  const cuenta = await cuentaDe(uid, { vinculada: true });
  const id = String(request.data?.id || '');
  if (!id || id.includes('/') || id.length > 120) throw new HttpsError('invalid-argument', 'Pedido no válido.');
  const snap = await db.collection('pedidos').doc(id).get();
  if (!snap.exists || snap.data().clienteId !== cuenta.clienteId) throw new HttpsError('not-found', 'No encontramos ese pedido.');
  const p = snap.data();
  const ahora = new Date();
  const estado = estadoDePedido(p);
  if (!seSigue(p, ahoraAR(ahora).fecha)) return { estado, ubicacion: null };
  const camioneta = (await db.collection('chofer_ubicaciones').doc(String(p.repartoId)).get()).data();
  return { estado, ubicacion: ubicacionParaCliente(camioneta, ahora.getTime()) };
});

export const clienteComprobantes = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid } = identidad(request);
  const cuenta = await cuentaDe(uid, { vinculada: true });
  const { cursor, limite, buscar } = request.data || {};
  return paginar({
    coleccion: 'boletas_venta', clienteId: cuenta.clienteId, filtros: filtrosDe(request.data), cursor, limite, buscar,
    armar: boletaParaCliente, coincide: coincideBoleta, leer: leerPagina,
  });
});

/** Un comprobante entero, solo si es de este cliente. */
export const clienteComprobante = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid } = identidad(request);
  const cuenta = await cuentaDe(uid, { vinculada: true });
  const id = String(request.data?.id || '');
  if (!id || id.includes('/') || id.length > 120) throw new HttpsError('invalid-argument', 'Comprobante no válido.');
  const snap = await db.collection('boletas_venta').doc(id).get();
  // Si es de otro cliente, se contesta igual que si no existiera.
  if (!snap.exists || snap.data().clienteId !== cuenta.clienteId) throw new HttpsError('not-found', 'No encontramos ese comprobante.');
  return { comprobante: boletaParaCliente(snap.id, snap.data()), cliente: snap.data().clienteNombre || cuenta.local };
});

/** Un pedido confirmado se suma al que esta misma cuenta ya tenía abierto para ese día. Los avisos para una persona van aparte. */
const anotarPedidoDeCuenta = async ({ cuenta, uid, pedido, sumar }) => {
  const clienteId = cuenta.estado === 'vinculada' ? cuenta.clienteId : null;
  const cupo = db.collection('pedidos_limites').doc(`cuenta_anotados_${uid}_${pedido.fecha.replaceAll('-', '')}`);
  return db.runTransaction(async (tx) => {
    const abiertos = clienteId && sumar
      ? await tx.get(db.collection('pedidos').where('clienteId', '==', clienteId).where('fecha', '==', pedido.fecha).where('estado', '==', 'pendiente'))
      : null;
    const abierto = abiertos?.docs.find((d) => d.data().cuentaUid === uid && esPedidoReal(d.data()));
    const n = ((await tx.get(cupo)).data()?.n || 0) + 1;
    if (n > MAX_ANOTADOS_POR_DIA) return false;
    tx.set(cupo, { n, updatedAt: FieldValue.serverTimestamp() });
    const ref = abierto?.ref || db.collection('pedidos').doc();
    const base = Date.now().toString(36);
    const renglones = pedido.renglones.map((texto, i) => ({ id: `lin_${ref.id}_${base}_${i}`, texto, hecha: false }));
    if (abierto) {
      tx.update(ref, { renglones: FieldValue.arrayUnion(...renglones), novedadBot: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
    } else {
      tx.set(ref, {
        fecha: pedido.fecha,
        cliente: pedido.cliente,
        clienteId,
        renglones,
        estado: 'pendiente',
        origen: 'web', // así aparece en Hoy y en los avisos como cualquier pedido de la página
        cuentaUid: uid,
        ...(pedido.etiqueta ? { etiqueta: pedido.etiqueta } : {}),
        notas: `Cuenta de la página (${clienteId ? 'cliente vinculado' : 'sin vincular'}). Teléfono: ${cuenta.telefono}`,
        novedadBot: FieldValue.serverTimestamp(),
        creada: new Date().toISOString(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    return true;
  });
};

export const clienteChat = onCall({ region: REGION, memory: '256MiB', timeoutSeconds: 30, maxInstances: 5 }, async (request) => {
  const { uid } = identidad(request);
  const cuenta = await cuentaDe(uid);
  const texto = request.data?.texto;
  if (typeof texto !== 'string' || !texto.trim() || texto.length > 500) throw new HttpsError('invalid-argument', 'Mensaje no válido.');
  const ahora = new Date();
  const reloj = ahoraAR(ahora);
  const hora = `${reloj.fecha.replaceAll('-', '')}${String(Math.floor(reloj.minutos / 60)).padStart(2, '0')}`;
  if (await limitar(`cuenta_chat_${uid}_${hora}`, MAX_POR_HORA)) {
    return { respuestas: [`Escribiste muchos mensajes seguidos. Esperá un rato y seguimos. ${AVISO_WHATSAPP}`], estado: 'menu' };
  }

  const vinculada = cuenta.estado === 'vinculada' && !!cuenta.clienteId;
  const refConversacion = db.collection('pedidos_conversaciones').doc(`cuenta_${uid}`);
  const previa = (await refConversacion.get()).data() || {};
  const catalogo = await cargarCatalogo();
  let ultimos = { ultimoPedido: null, ultimosPedidos: [] };
  if (vinculada) {
    // Solo los últimos del cliente (una página corta), no todo el historial.
    const docs = (await db.collection('pedidos').where('clienteId', '==', cuenta.clienteId).orderBy('fecha', 'desc').limit(10).get()).docs.map((d) => d.data());
    ultimos = { ultimoPedido: ultimoPedidoDe(docs, cuenta.clienteId), ultimosPedidos: ultimosPedidosDe(docs, cuenta.clienteId) };
  }
  const salida = await responder(
    { canal: 'web', estado: previa.estado, pendiente: previa.pendiente, texto, ahora, identificado: vinculada, conCuenta: true, titular: false },
    { ...catalogo, ...ultimos, llm },
  );

  const respuestas = [...salida.respuestas];
  const pedido = pedidoParaHoy({
    accion: salida.accion, texto, contacto: { nombre: vinculada ? cuenta.clienteNombre || cuenta.local : `${cuenta.local} (${cuenta.nombre})`, telefono: cuenta.telefono }, reloj, canal: 'web',
  });
  if (pedido) {
    const confirmado = salida.accion.tipo === 'crearPedido';
    if (confirmado && !vinculada) pedido.renglones = ['⚠ Pedido de una cuenta sin vincular', ...pedido.renglones];
    const anotado = await anotarPedidoDeCuenta({ cuenta, uid, pedido, sumar: confirmado });
    if (!anotado) respuestas.splice(0, respuestas.length, `Por hoy no puedo anotar más desde este chat. ${AVISO_WHATSAPP}`);
  }
  const nuevos = [
    { de: 'cliente', texto: texto.trim(), en: ahora.toISOString() },
    ...respuestas.map((r) => ({ de: 'bot', texto: r, en: ahora.toISOString() })),
  ];
  // El historial se vuelve a leer al guardar: mientras el bot pensaba pudo llegar un comprobante a esta misma charla.
  await db.runTransaction(async (tx) => {
    const historial = [...((await tx.get(refConversacion)).data()?.historial || []), ...nuevos].slice(-MAX_HISTORIAL);
    tx.set(refConversacion, {
      canal: 'cuenta', clienteId: vinculada ? cuenta.clienteId : null, estado: salida.estado, pendiente: salida.pendiente || null,
      historial, ultimoEntrante: ahora.toISOString(), updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { respuestas, estado: salida.estado, ...(salida.lista ? { lista: salida.lista } : {}) };
});

// ───────────────────────── Funciones del gerente ─────────────────────────
// Sin región a propósito: Mi Reparto llama a sus funciones en la región por defecto (igual que src/equipo.js).

const cuentaParaGerente = (id, c) => ({
  uid: id, nombre: c.nombre, local: c.local, direccion: c.direccion, telefono: c.telefono, email: c.email,
  emailVerificado: !!c.emailVerificado, estado: c.estado, clienteId: c.clienteId || null, cliente: c.clienteNombre || null, creada: c.creada || '',
});

/** Lista de cuentas de a páginas, con filtro de estado y buscador por nombre, local, mail o teléfono. */
export const clienteCuentasListar = onCall({ maxInstances: 3 }, async (request) => {
  await exigirGerente(request);
  const { estado, buscar, cursor, limite } = request.data || {};
  const pagina = tope(limite);
  const texto = limpiar(buscar, 60).toLowerCase();
  const digitos = texto.replace(/\D/g, '');
  const items = [];
  let desde = cursor ? String(cursor) : null;
  let revisados = 0;
  let agotado = false;
  while (!agotado && items.length <= pagina && revisados < MAX_REVISADOS) {
    let q = db.collection('clientes_cuentas');
    if (ESTADOS.includes(estado)) q = q.where('estado', '==', estado);
    q = q.orderBy('creada', 'desc');
    if (desde) q = q.startAfter(desde);
    const docs = (await q.limit(texto ? 60 : pagina + 1).get()).docs;
    if (docs.length < (texto ? 60 : pagina + 1)) agotado = true;
    for (const d of docs) {
      revisados += 1;
      desde = d.data().creada;
      const c = d.data();
      const coincide = !texto || `${c.nombre} ${c.local} ${c.email}`.toLowerCase().includes(texto)
        || (digitos.length >= 4 && String(c.telefono).replace(/\D/g, '').includes(digitos));
      if (coincide) items.push(cuentaParaGerente(d.id, c));
      if (items.length > pagina) break;
    }
  }
  if (items.length > pagina) {
    items.length = pagina;
    return { items, siguiente: items[pagina - 1].creada };
  }
  return { items, siguiente: agotado ? null : desde }; // si se cortó por el tope, se sigue desde ahí
});

/** Fichas de clientes que podrían ser esta cuenta: mismo teléfono o nombre parecido. Un gerente decide. */
export const clienteCuentaSugerencias = onCall({ maxInstances: 3 }, async (request) => {
  await exigirGerente(request);
  const uid = String(request.data?.uid || '');
  if (!uid || uid.includes('/')) throw new HttpsError('invalid-argument', 'Cuenta no válida.');
  const snap = await refCuenta(uid).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Esa cuenta no existe.');
  const c = snap.data();
  const buscado = normalizarTelefonoAR(c.telefono);
  // Sin texto se sugiere por teléfono y nombre de la cuenta; con texto, el gerente busca a mano por nombre de la ficha.
  const manual = limpiar(request.data?.buscar, 60).toLowerCase();
  const palabras = (manual.length >= 2 ? manual : limpiar(`${c.local} ${c.nombre}`, 140).toLowerCase()).split(' ').filter((p) => p.length >= (manual ? 2 : 4));
  const fichas = (await db.collection('contactos').get()).docs.map((d) => ({ id: d.id, ...d.data() })).filter((f) => f.activo !== false && f.roles?.cliente);
  const sugeridos = fichas
    .map((f) => {
      const mismoTel = !manual && !!buscado && [f.contacto?.telefono, ...(f.contacto?.telefonosExtra || [])].some((t) => normalizarTelefonoAR(t) === buscado);
      const parecido = palabras.some((p) => String(f.nombre || '').toLowerCase().includes(p));
      return { id: f.id, nombre: f.nombre || '', direccion: f.contacto?.direccion || '', mismoTel, parecido };
    })
    .filter((f) => f.mismoTel || f.parecido)
    .sort((a, b) => Number(b.mismoTel) - Number(a.mismoTel))
    .slice(0, 8);
  return { sugeridos };
});

/** Ajustes del ingreso de clientes. Sin datos los lee; con { validarMail: true | false } prende o apaga pedir que confirmen el mail. */
export const clienteCuentasAjustes = onCall({ maxInstances: 3 }, async (request) => {
  const por = await exigirGerente(request);
  const { validarMail } = request.data || {};
  if (typeof validarMail === 'boolean') {
    await refAjustes.set({ validarMail, actualizadoPor: por, updatedAt: FieldValue.serverTimestamp() });
    logger.info('ajustes de cuentas de clientes', { validarMail, por });
  }
  return { validarMail: await pideMail() };
});

/** accion: 'vincular' (con clienteId, y comprobado: true si no confirmó el mail) | 'desvincular' | 'bloquear' | 'desbloquear'. */
export const clienteCuentaActualizar = onCall({ maxInstances: 3 }, async (request) => {
  const por = await exigirGerente(request);
  const { uid, accion, clienteId } = request.data || {};
  const id = String(uid || '');
  if (!id || id.includes('/')) throw new HttpsError('invalid-argument', 'Cuenta no válida.');
  const ref = refCuenta(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Esa cuenta no existe.');
  const c = snap.data();
  // Al cambiar de ficha se borra la charla: puede nombrar pedidos del cliente anterior.
  const olvidarCharla = () => db.collection('pedidos_conversaciones').doc(`cuenta_${snap.id}`).delete();
  const marca = { updatedAt: FieldValue.serverTimestamp(), actualizadaPor: por };
  if (accion === 'vincular') {
    if (c.estado === 'bloqueada') throw new HttpsError('failed-precondition', 'Desbloqueá la cuenta antes de vincularla.');
    // Con el mail sin confirmar cualquiera puede decir que es otro. Lo que da acceso es que un gerente lo compruebe por
    // teléfono: tiene que decirlo expresamente (`comprobado`). Con el interruptor prendido, sin mail confirmado no se puede.
    const usuario = await getAuth().getUser(snap.id).catch(() => null);
    if (!usuario) throw new HttpsError('not-found', 'Esa cuenta ya no existe.');
    if (!usuario.emailVerified) {
      if (await pideMail()) throw new HttpsError('failed-precondition', 'Esa persona todavía no confirmó su mail.');
      if (request.data?.comprobado !== true) throw new HttpsError('failed-precondition', 'Esa persona no confirmó su mail. Llamala antes al teléfono de la ficha.');
    }
    const ficha = (await db.collection('contactos').doc(String(clienteId || 'x')).get());
    if (!ficha.exists || ficha.data().activo === false || !ficha.data().roles?.cliente) throw new HttpsError('invalid-argument', 'Esa ficha no es de un cliente activo.');
    await ref.update({ ...marca, estado: 'vinculada', clienteId: ficha.id, clienteNombre: ficha.data().nombre || '', vinculadaEn: new Date().toISOString() });
    if (c.clienteId !== ficha.id) await olvidarCharla();
  } else if (accion === 'desvincular') {
    await ref.update({ ...marca, estado: 'pendiente', clienteId: null, clienteNombre: FieldValue.delete() });
    await olvidarCharla();
  } else if (accion === 'bloquear') {
    await ref.update({ ...marca, estado: 'bloqueada' });
    await getAuth().revokeRefreshTokens(snap.id).catch(() => {});
  } else if (accion === 'desbloquear') {
    await ref.update({ ...marca, estado: c.clienteId ? 'vinculada' : 'pendiente' });
  } else {
    throw new HttpsError('invalid-argument', 'Acción no válida.');
  }
  logger.info('cuenta de cliente actualizada', { accion, por });
  return { ok: true };
});

const PAGINA_CUENTA = 'https://frigorificolatrinidad.com.ar/cuenta';
/** Mensaje ya escrito para el WhatsApp de quien manda, o null si la ficha no tiene un celular que sirva. */
export const avisoWhatsapp = (contacto, conCuenta) => {
  const numero = normalizarTelefonoAR(contacto?.contacto?.telefono);
  if (!numero) return null;
  return {
    numero: numero.replace(/\D/g, ''),
    texto: conCuenta
      ? `Hola! Te dejamos un comprobante en tu cuenta de La Trinidad. Lo ves tocando acá: ${PAGINA_CUENTA}`
      : `Hola! Ahora podés ver tus comprobantes y hacer pedidos en la página de La Trinidad. Creá tu cuenta tocando acá: ${PAGINA_CUENTA}`,
  };
};

/**
 * Manda el comprobante de una boleta al chat de las cuentas vinculadas a ese cliente (lo usa el asistente del celular).
 *  - { boletaId, enviar: false } → { cuentas: [{ nombre, local }], enviado: fecha ISO | null, whatsapp }. No manda nada.
 *  - { boletaId, enviar: true, reenviar } → { ok: true, cuentas: cantidad, whatsapp }.
 * `whatsapp` ({ numero, texto } o null) es para que quien manda le avise desde SU WhatsApp con un link wa.me: con cuenta,
 * que tiene un comprobante; sin cuenta, la invitación a crearla. No usa la API de Meta ni sale solo.
 * El cliente sale de la boleta, no de quien llama. Un doble toque no repite: para mandarlo otra vez va `reenviar: true`.
 */
export const comprobanteAlChat = onCall({ maxInstances: 3 }, async (request) => {
  const por = await exigirPermiso(request, 'facturar');
  const { boletaId, enviar, reenviar } = request.data || {};
  const id = String(boletaId || '');
  if (!id || id.includes('/') || id.length > 120) throw new HttpsError('invalid-argument', 'Boleta no válida.');
  const refBoleta = db.collection('boletas_venta').doc(id);
  const refEnvio = db.collection('clientes_envios').doc(id);
  return db.runTransaction(async (tx) => {
    const [boleta, envio] = await Promise.all([tx.get(refBoleta), tx.get(refEnvio)]);
    if (!boleta.exists) throw new HttpsError('not-found', 'No encontramos esa boleta.');
    const b = boleta.data();
    if (b.anulada) throw new HttpsError('failed-precondition', 'Esa boleta está anulada.');
    if (!b.clienteId) throw new HttpsError('failed-precondition', 'Esa boleta no tiene un cliente de la ficha.');
    const cuentas = (await tx.get(db.collection('clientes_cuentas').where('clienteId', '==', b.clienteId).where('estado', '==', 'vinculada'))).docs;
    const whatsapp = avisoWhatsapp((await tx.get(db.collection('contactos').doc(b.clienteId))).data(), cuentas.length > 0);
    // Si la boleta cambió de cliente, lo mandado al anterior no cuenta.
    const previo = envio.exists && envio.data().clienteId === b.clienteId ? envio.data() : null;
    if (enviar !== true) return { cuentas: cuentas.map((c) => ({ nombre: c.data().nombre, local: c.data().local })), enviado: previo?.en || null, whatsapp };
    if (!cuentas.length) throw new HttpsError('failed-precondition', 'Ese cliente todavía no tiene una cuenta vinculada en la página.');
    if (previo && reenviar !== true) return { ok: true, cuentas: previo.cuentas, whatsapp };

    const en = new Date().toISOString();
    const charlas = cuentas.map((c) => db.collection('pedidos_conversaciones').doc(`cuenta_${c.id}`));
    const previas = await Promise.all(charlas.map((r) => tx.get(r)));
    const [, m, d] = String(b.fecha || '').split('-');
    const mensaje = { de: 'bot', texto: `Te mandamos el comprobante${d ? ` del ${Number(d)}/${Number(m)}` : ''}.`, en, comprobanteId: id };
    charlas.forEach((r, i) => tx.set(r, {
      canal: 'cuenta', clienteId: b.clienteId, historial: [...(previas[i].data()?.historial || []), mensaje].slice(-MAX_HISTORIAL),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true })); // sin tocar `estado`: si estaba a mitad de un pedido, sigue igual
    tx.set(refEnvio, { clienteId: b.clienteId, cuentas: cuentas.length, en, por });
    return { ok: true, cuentas: cuentas.length, whatsapp };
  });
});
