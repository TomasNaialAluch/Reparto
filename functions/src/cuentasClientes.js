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
import { exigirGerente } from './equipo.js';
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

/** Lo que puede ver el cliente de un pedido suyo. Sin notas, etiquetas, teléfonos ni nada interno. */
export const pedidoParaCliente = (id, p) => ({
  id,
  fecha: p.fecha || '',
  estado: ['pendiente', 'armado', 'entregado'].includes(p.estado) ? p.estado : 'pendiente',
  renglones: (p.renglones || []).map((r) => (typeof r === 'string' ? r : r?.texto)).filter(Boolean).slice(0, 60),
});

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
      if (coincide(item, buscar)) items.push(item);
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
  if (filtros.estado) q = q.where('estado', '==', filtros.estado);
  if (filtros.desde) q = q.where('fecha', '>=', filtros.desde);
  if (filtros.hasta) q = q.where('fecha', '<=', filtros.hasta);
  q = q.orderBy('fecha', 'desc').orderBy(FieldPath.documentId(), 'desc');
  if (desde) q = q.startAfter(desde[0], desde[1]);
  return (await q.limit(lote).get()).docs.map((d) => ({ id: d.id, data: d.data() }));
};

const filtrosDe = (data) => ({
  desde: fechaValida(data?.desde),
  hasta: fechaValida(data?.hasta),
  estado: ['pendiente', 'armado', 'entregado'].includes(data?.estado) ? data.estado : null,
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
  const [enCurso, delMes] = await Promise.all([
    db.collection('pedidos').where('clienteId', '==', clienteId).where('estado', 'in', ['pendiente', 'armado']).count().get(),
    db.collection('boletas_venta').where('clienteId', '==', clienteId).where('fecha', '>=', mes)
      .aggregate({ cantidad: AggregateField.count(), total: AggregateField.sum('total') }).get(),
  ]);
  const m = delMes.data();
  return { pedidosEnCurso: enCurso.data().count, comprobantesDelMes: m.cantidad, compradoDelMes: Number(m.total) || 0 };
};

export const clienteMiCuenta = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid, verificado } = identidad(request);
  const snap = await refCuenta(uid).get();
  if (!snap.exists) return { registrada: false };
  const c = snap.data();
  if (verificado && !c.emailVerificado) await refCuenta(uid).update({ emailVerificado: true });
  const base = { registrada: true, estado: c.estado, nombre: c.nombre, local: c.local, direccion: c.direccion, telefono: c.telefono, emailVerificado: verificado };
  const conversacion = (await db.collection('pedidos_conversaciones').doc(`cuenta_${uid}`).get()).data();
  const historial = (conversacion?.historial || []).map((m) => ({ de: m.de, texto: m.texto, en: m.en }));
  if (c.estado !== 'vinculada' || !c.clienteId) return { ...base, historial };
  const ficha = (await db.collection('contactos').doc(c.clienteId).get()).data() || {};
  return { ...base, cliente: ficha.nombre || c.local, resumen: await resumenDe(c.clienteId), historial };
});

export const clientePedidos = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid } = identidad(request);
  const cuenta = await cuentaDe(uid, { vinculada: true });
  const { cursor, limite, buscar } = request.data || {};
  return paginar({
    coleccion: 'pedidos', clienteId: cuenta.clienteId, filtros: filtrosDe(request.data), cursor, limite, buscar,
    armar: pedidoParaCliente, coincide: coincidePedido, leer: leerPagina,
  });
});

export const clienteComprobantes = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const { uid } = identidad(request);
  const cuenta = await cuentaDe(uid, { vinculada: true });
  const { cursor, limite, buscar } = request.data || {};
  const { estado: _sin, ...filtros } = filtrosDe(request.data); // las boletas no tienen estado de pedido
  return paginar({
    coleccion: 'boletas_venta', clienteId: cuenta.clienteId, filtros, cursor, limite, buscar,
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

/** Suma el pedido al del día si el bot ya tenía uno abierto para ese cliente; si no, crea uno nuevo. */
const anotarPedidoDeCuenta = async ({ cuenta, uid, pedido }) => {
  const clienteId = cuenta.estado === 'vinculada' ? cuenta.clienteId : null;
  const cupo = db.collection('pedidos_limites').doc(`cuenta_anotados_${uid}_${pedido.fecha.replaceAll('-', '')}`);
  return db.runTransaction(async (tx) => {
    const abiertos = clienteId
      ? await tx.get(db.collection('pedidos').where('clienteId', '==', clienteId).where('fecha', '==', pedido.fecha).where('estado', '==', 'pendiente'))
      : null;
    const abierto = abiertos?.docs.find((d) => d.data().origen === 'cuenta' && !d.data().etiqueta);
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
        cliente: clienteId ? cuenta.local : `${pedido.cliente} · cuenta sin vincular`,
        clienteId,
        renglones,
        estado: 'pendiente',
        origen: 'cuenta',
        ...(pedido.etiqueta ? { etiqueta: pedido.etiqueta } : {}),
        notas: `Cuenta de la página. Teléfono: ${cuenta.telefono}`,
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
    { canal: 'web', estado: previa.estado, pendiente: previa.pendiente, texto, ahora, identificado: vinculada, titular: false },
    { ...catalogo, ...ultimos, llm },
  );

  const respuestas = [...salida.respuestas];
  const pedido = pedidoParaHoy({
    accion: salida.accion, texto, contacto: { nombre: cuenta.nombre, telefono: cuenta.telefono }, reloj, canal: 'web',
  });
  if (pedido) {
    const anotado = await anotarPedidoDeCuenta({ cuenta, uid, pedido });
    if (!anotado) respuestas.splice(0, respuestas.length, `Por hoy no puedo anotar más desde este chat. ${AVISO_WHATSAPP}`);
  }
  const historial = [
    ...(previa.historial || []),
    { de: 'cliente', texto: texto.trim(), en: ahora.toISOString() },
    ...respuestas.map((r) => ({ de: 'bot', texto: r, en: ahora.toISOString() })),
  ].slice(-MAX_HISTORIAL);
  await refConversacion.set({
    canal: 'cuenta', clienteId: vinculada ? cuenta.clienteId : null, estado: salida.estado, pendiente: salida.pendiente || null,
    historial, ultimoEntrante: ahora.toISOString(), updatedAt: FieldValue.serverTimestamp(),
  });
  return { respuestas, estado: salida.estado, ...(salida.lista ? { lista: salida.lista } : {}) };
});

// ───────────────────────── Funciones del gerente ─────────────────────────

const cuentaParaGerente = (id, c) => ({
  uid: id, nombre: c.nombre, local: c.local, direccion: c.direccion, telefono: c.telefono, email: c.email,
  emailVerificado: !!c.emailVerificado, estado: c.estado, clienteId: c.clienteId || null, cliente: c.clienteNombre || null, creada: c.creada || '',
});

/** Lista de cuentas de a páginas, con filtro de estado y buscador por nombre, local, mail o teléfono. */
export const clienteCuentasListar = onCall({ region: REGION, maxInstances: 3 }, async (request) => {
  await exigirGerente(request);
  const { estado, buscar, cursor, limite } = request.data || {};
  const pagina = tope(limite);
  const texto = limpiar(buscar, 60).toLowerCase();
  const digitos = texto.replace(/\D/g, '');
  const items = [];
  let desde = cursor ? String(cursor) : null;
  let revisados = 0;
  let siguiente = null;
  while (items.length <= pagina && revisados < MAX_REVISADOS) {
    let q = db.collection('clientes_cuentas');
    if (ESTADOS.includes(estado)) q = q.where('estado', '==', estado);
    q = q.orderBy('creada', 'desc');
    if (desde) q = q.startAfter(desde);
    const docs = (await q.limit(texto ? 60 : pagina + 1).get()).docs;
    if (!docs.length) break;
    for (const d of docs) {
      revisados += 1;
      desde = d.data().creada;
      const c = d.data();
      const coincide = !texto || `${c.nombre} ${c.local} ${c.email}`.toLowerCase().includes(texto)
        || (digitos.length >= 4 && String(c.telefono).replace(/\D/g, '').includes(digitos));
      if (coincide) items.push(cuentaParaGerente(d.id, c));
      if (items.length > pagina) break;
    }
    if (docs.length < (texto ? 60 : pagina + 1)) break;
  }
  if (items.length > pagina) { items.length = pagina; siguiente = items[pagina - 1].creada; }
  return { items, siguiente };
});

/** Fichas de clientes que podrían ser esta cuenta: mismo teléfono o nombre parecido. Un gerente decide. */
export const clienteCuentaSugerencias = onCall({ region: REGION, maxInstances: 3 }, async (request) => {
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

/** accion: 'vincular' (con clienteId) | 'desvincular' | 'bloquear' | 'desbloquear'. */
export const clienteCuentaActualizar = onCall({ region: REGION, maxInstances: 3 }, async (request) => {
  const por = await exigirGerente(request);
  const { uid, accion, clienteId } = request.data || {};
  const id = String(uid || '');
  if (!id || id.includes('/')) throw new HttpsError('invalid-argument', 'Cuenta no válida.');
  const ref = refCuenta(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Esa cuenta no existe.');
  const c = snap.data();
  const marca = { updatedAt: FieldValue.serverTimestamp(), actualizadaPor: por };
  if (accion === 'vincular') {
    if (c.estado === 'bloqueada') throw new HttpsError('failed-precondition', 'Desbloqueá la cuenta antes de vincularla.');
    // Con mail sin verificar cualquiera podría decir que es otro: se pide la confirmación del mail antes de dar datos.
    const usuario = await getAuth().getUser(snap.id).catch(() => null);
    if (!usuario?.emailVerified) throw new HttpsError('failed-precondition', 'El mail de esa cuenta todavía no está verificado.');
    const ficha = (await db.collection('contactos').doc(String(clienteId || 'x')).get());
    if (!ficha.exists || ficha.data().activo === false || !ficha.data().roles?.cliente) throw new HttpsError('invalid-argument', 'Esa ficha no es de un cliente activo.');
    await ref.update({ ...marca, estado: 'vinculada', clienteId: ficha.id, clienteNombre: ficha.data().nombre || '', vinculadaEn: new Date().toISOString() });
  } else if (accion === 'desvincular') {
    await ref.update({ ...marca, estado: 'pendiente', clienteId: null, clienteNombre: FieldValue.delete() });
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
