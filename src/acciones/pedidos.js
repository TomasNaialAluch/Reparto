// Pedidos del día (`pedidos`) y repartos del día (`pedidos_repartos`).
import {
  addDoc, collection, deleteDoc, doc, getDocs, query, runTransaction, serverTimestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { generarIdPesada } from '../utils/pesadas';
import { leerPrecio } from '../utils/datosFiscales';
import { proximoNumero } from '../utils/repartosPedidos';
import { selloDeVenta } from '../utils/vendedores';
import { leerUno } from './lecturas';

const COLECCION = 'pedidos';
const REPARTOS = 'pedidos_repartos';

/** Estado que corresponde según los renglones (un pedido entregado no vuelve solo atrás). */
const estadoSegunRenglones = (estadoActual, renglones) => {
  if (estadoActual === 'entregado') return 'entregado';
  return renglones.length > 0 && renglones.every((r) => r.hecha) ? 'armado' : 'pendiente';
};

export const crearPedido = async (fecha, {
  cliente, clienteId = null, origen = 'manual', renglones = [], notas = '', confirmado = false, sinFicha = false,
}) => {
  const nombre = String(cliente || '').trim();
  if (!nombre) throw new Error('Falta el nombre');
  const ref = await addDoc(collection(db, COLECCION), {
    fecha,
    cliente: nombre,
    clienteId,
    renglones: renglones.map((texto) => ({ id: generarIdPesada('lin'), texto, hecha: false })),
    estado: 'pendiente',
    origen,
    notas,
    ...(sinFicha ? { sinFicha: true } : {}), // nombre anotado a mano: la boleta se propone a Consumidor final
    ...(confirmado ? { confirmadoEn: serverTimestamp() } : {}),
    creada: new Date().toISOString(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
};

/**
 * Varios pedidos dictados juntos, y el reparto al que van: o se guarda todo o no se guarda nada.
 * `pedidos`: [{ id, cliente, clienteId, sinFicha, renglones: ['20 kg de nalga'], notas }]. El `id` lo pone quien llama: si se
 * corta la señal y se repite, los que ya estaban no se duplican ni se pisan.
 * `reparto`: null (sin reparto), { id } o { nuevo: id, descripcion }. Devuelve { repartoId, numero }.
 */
export const guardarPedidosJuntos = async (fecha, pedidos, reparto = null) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) throw new Error('La fecha no es válida.');
  if (!pedidos.length) throw new Error('No hay ningún pedido elegido.');
  const listos = pedidos.map((p) => ({ ...p, cliente: String(p.cliente || '').trim(), renglones: (p.renglones || []).map((t) => String(t || '').trim()).filter(Boolean) }));
  const mal = listos.find((p) => !p.cliente || !p.renglones.length);
  if (mal) throw new Error(mal.cliente ? `El pedido de ${mal.cliente} está vacío.` : 'Hay un pedido sin nombre.');
  const delDia = reparto?.nuevo ? (await getDocs(query(collection(db, REPARTOS), where('fecha', '==', fecha)))).docs.map((d) => ({ id: d.id, ...d.data() })) : [];
  return runTransaction(db, async (tx) => {
    const refReparto = reparto ? doc(db, REPARTOS, reparto.nuevo || reparto.id) : null;
    const actual = refReparto ? await tx.get(refReparto) : null;
    const estaban = await Promise.all(listos.map((p) => tx.get(doc(db, COLECCION, p.id))));
    const creado = actual?.exists() ? actual.data() : null;
    if (reparto?.id && !creado) throw new Error('Ese reparto ya no existe. Elegí otro.');
    if (creado && creado.fecha !== fecha) throw new Error('Ese reparto es de otro día.');
    const numero = creado ? creado.numero : reparto ? proximoNumero(delDia) : null;
    if (reparto && !creado) tx.set(refReparto, { fecha, numero, descripcion: String(reparto.descripcion || '').trim(), createdAt: serverTimestamp() });
    const ahora = Date.now();
    listos.forEach((p, i) => {
      if (estaban[i].exists()) {
        // Ya había entrado en un intento anterior: no se duplica, pero va al reparto que se eligió ahora.
        if ((estaban[i].data().repartoId || null) !== (refReparto?.id || null)) tx.update(estaban[i].ref, { repartoId: refReparto?.id || null, updatedAt: serverTimestamp() });
        return;
      }
      tx.set(doc(db, COLECCION, p.id), {
        fecha, cliente: p.cliente, clienteId: p.clienteId || null,
        renglones: p.renglones.map((texto) => ({ id: generarIdPesada('lin'), texto, hecha: false })),
        estado: 'pendiente', origen: 'manual', notas: String(p.notas || '').trim(),
        ...(p.sinFicha ? { sinFicha: true } : {}),
        repartoId: refReparto?.id || null,
        creada: new Date(ahora + i).toISOString(), // en el orden en que se dictaron
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    return { repartoId: refReparto?.id || null, numero };
  });
};

/** Alguien habló con la persona y es real: pasa a los cuadritos, sin las notas "⚠" del bot. */
export const confirmarPedido = async (pedidoId) => {
  const ref = doc(db, COLECCION, pedidoId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const renglones = (snap.data().renglones || []).filter((r) => !String(r.texto).startsWith('⚠'));
    tx.update(ref, {
      renglones,
      etiqueta: null,
      estado: estadoSegunRenglones('pendiente', renglones),
      confirmadoEn: serverTimestamp(),
      vistoEn: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
};

/** Modifica los renglones dentro de una transacción y recalcula el estado. */
const editarRenglones = async (pedidoId, transformar, mas = () => ({})) => {
  const ref = doc(db, COLECCION, pedidoId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const datos = snap.data();
    const nuevos = transformar(datos.renglones || []);
    tx.update(ref, {
      renglones: nuevos,
      estado: estadoSegunRenglones(datos.estado, nuevos),
      ...mas(datos),
      updatedAt: serverTimestamp(),
    });
  });
};

export const agregarRenglon = async (pedidoId, texto) => {
  const limpio = String(texto || '').trim();
  if (!limpio) return;
  await editarRenglones(pedidoId, (r) => [...r, { id: generarIdPesada('lin'), texto: limpio, hecha: false }]);
};

export const alternarRenglon = (pedidoId, renglonId) => editarRenglones(
  pedidoId, (r) => r.map((x) => (x.id === renglonId ? { ...x, hecha: !x.hecha } : x)),
);

/** Tilda o destilda un renglón, diga lo que diga ahora (para no invertirlo por error). */
export const marcarRenglon = (pedidoId, renglonId, hecha) => editarRenglones(
  pedidoId, (r) => r.map((x) => (x.id === renglonId ? { ...x, hecha: !!hecha } : x)),
);

/** Cambia el texto de un renglón. */
export const corregirRenglon = async (pedidoId, renglonId, texto) => {
  const limpio = String(texto || '').trim();
  if (!limpio) throw new Error('Falta el texto del renglón');
  await editarRenglones(pedidoId, (r) => r.map((x) => (x.id === renglonId ? { ...x, texto: limpio } : x)));
};

/** La cruz del cuaderno: tacha (o destacha) el pedido entero. */
export const armarTodo = (pedidoId, hecha) => editarRenglones(pedidoId, (r) => r.map((x) => ({ ...x, hecha })));

/** Anota los kg de un renglón (texto libre: "3,5"); vacío lo borra. */
export const fijarKgRenglon = (pedidoId, renglonId, kg) => editarRenglones(
  pedidoId, (r) => r.map((x) => (x.id === renglonId ? { ...x, kg: String(kg ?? '').trim() } : x)),
);

/** Lo que cargó el operario, para avisarle al gerente: un solo aviso por pedido, que se va completando (utils/ventasOperario.js). */
const conAviso = (quien, pesos) => (datos) => {
  if (!quien) return {};
  const ya = datos.cargaOperario?.pesos || {};
  const nuevos = Object.fromEntries(pesos.map(({ id, kg }) => {
    const antes = String((datos.renglones || []).find((r) => r.id === id)?.kg || '');
    const limpio = String(kg ?? '').trim();
    return [id, { kg: limpio, antes: antes !== limpio ? antes : ya[id]?.antes || '' }];
  }));
  return { cargaOperario: { por: quien.por, nombre: quien.nombre || '', en: serverTimestamp(), pesos: { ...ya, ...nuevos } } };
};

/**
 * Pesar: anota los kilos reales y, si hay kilos, tilda el renglón solo (preparado). Vacío borra los kilos.
 * `quien` ({ por, nombre }) lo pasa solo la pantalla del operario: así le llega el aviso al gerente.
 */
export const pesarRenglon = (pedidoId, renglonId, kg, quien = null) => editarRenglones(pedidoId, (r) => r.map((x) => {
  if (x.id !== renglonId) return x;
  const limpio = String(kg ?? '').trim();
  return { ...x, kg: limpio, hecha: limpio && leerPrecio(limpio) > 0 ? true : x.hecha };
}), conAviso(quien, [{ id: renglonId, kg }]));

/** Pesar varios renglones de una vez. `pesos`: [{ id, kg }]. */
export const pesarRenglones = (pedidoId, pesos) => editarRenglones(pedidoId, (r) => r.map((x) => {
  const p = pesos.find((y) => y.id === x.id);
  return p ? { ...x, kg: String(p.kg).trim(), hecha: true } : x;
}));

export const quitarRenglon = (pedidoId, renglonId) => editarRenglones(pedidoId, (r) => r.filter((x) => x.id !== renglonId));

export const marcarEntregado = async (pedidoId, entregado) => {
  const ref = doc(db, COLECCION, pedidoId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const renglones = snap.data().renglones || [];
    tx.update(ref, {
      estado: entregado ? 'entregado' : estadoSegunRenglones('pendiente', renglones),
      updatedAt: serverTimestamp(),
    });
  });
};

/**
 * Enlaza el pedido con la boleta que se hizo con sus kilos (el pedido pasa a "Con boleta").
 * `revisada`: era una venta del operario sin revisar; quien le hizo la boleta la revisó.
 */
export const vincularBoleta = async (pedidoId, boletaId, total, { revisada = false } = {}) => {
  await updateDoc(doc(db, COLECCION, pedidoId), {
    boletaId, boletaTotal: total, ...(revisada ? { 'revision.estado': 'aprobada' } : {}), updatedAt: serverTimestamp() });
};

export const eliminarPedido = async (pedidoId) => { await deleteDoc(doc(db, COLECCION, pedidoId)); };

export const renombrarPedido = async (pedidoId, cliente) => {
  const nombre = String(cliente || '').trim();
  if (!nombre) return;
  await updateDoc(doc(db, COLECCION, pedidoId), { cliente: nombre, updatedAt: serverTimestamp() });
};

/** "Resuelto" (Entrantes del bot) es el mismo estado que "entregado" en Hoy: queda igual en las dos páginas. */
export const marcarResuelto = (id, resuelto) => updateDoc(doc(db, COLECCION, id), {
  estado: resuelto ? 'entregado' : 'pendiente', updatedAt: serverTimestamp(),
});

export const marcarVisto = (id) => updateDoc(doc(db, COLECCION, id), { vistoEn: serverTimestamp() });

// ── Repartos del día ───────────────────────────────────────────────────────

/** `repartos`: los que ya hay ese día, para darle el número que sigue. */
export const crearReparto = async (fecha, repartos, descripcion = '') => {
  const ref = await addDoc(collection(db, REPARTOS), {
    fecha, numero: proximoNumero(repartos), descripcion: String(descripcion || '').trim(), createdAt: serverTimestamp(),
  });
  return ref.id;
};

export const cambiarDescripcion = (id, descripcion) => updateDoc(doc(db, REPARTOS, id), { descripcion: String(descripcion || '').trim() });

/**
 * Si el pedido ya tenía boleta, su venta pasa a contarse como Reparto (o vuelve a la de siempre si se lo saca del reparto).
 * Es un dato para las cuentas: si quien arma el reparto no puede tocar boletas, el pedido se asigna igual.
 */
const ajustarCanal = async (pedidosIds, enReparto) => {
  try {
    await Promise.all(pedidosIds.map(async (pid) => {
      const b = await leerUno('boletas_venta', (await leerUno(COLECCION, pid))?.boletaId);
      if (!b || b.ventaAMano || b.anulada) return;
      const { canal } = selloDeVenta({ cliente: (await leerUno('contactos', b.clienteId)) || { nombre: b.clienteNombre }, enReparto });
      if (canal !== b.canal) await updateDoc(doc(db, 'boletas_venta', b.id), { canal });
    }));
  } catch (e) { console.warn('El canal de la boleta quedó como estaba:', e?.code || e); }
};

/** Borra el reparto y suelta sus pedidos (los que se le pasan en `pedidosIds`). */
export const borrarReparto = async (id, pedidosIds = []) => {
  const lote = writeBatch(db);
  pedidosIds.forEach((pid) => lote.update(doc(db, COLECCION, pid), { repartoId: null, updatedAt: serverTimestamp() }));
  lote.delete(doc(db, REPARTOS, id));
  await lote.commit();
  await ajustarCanal(pedidosIds, false);
};

/** Anota que la lista de Mi Reparto de este reparto ya se armó (para no armarla dos veces). */
export const marcarListaArmada = (id, listaId) => updateDoc(doc(db, REPARTOS, id), { listaMiRepartoId: listaId });

/** Asigna varios pedidos a un reparto (o los suelta con null) en un solo paso. */
export const asignarPedidosAReparto = async (pedidosIds, repartoId) => {
  const lote = writeBatch(db);
  pedidosIds.forEach((pid) => lote.update(doc(db, COLECCION, pid), { repartoId: repartoId || null, updatedAt: serverTimestamp() }));
  await lote.commit();
  await ajustarCanal(pedidosIds, Boolean(repartoId));
};
