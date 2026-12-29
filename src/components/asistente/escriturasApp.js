// Escrituras reales a Firestore de las acciones del asistente (pedido, reparto, deuda, contacto, gasto y cheque).
// Hacen lo mismo que las pantallas correspondientes; la lógica de validación está en accionesApp.js.
import {
  addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../../firebase/config';
import { generarIdPesada } from '../../utils/pesadas';
import { normalizarNombre } from '../../utils/nombres';

export const crearPedidoDoc = async ({ fecha, cliente, clienteId, renglones, notas }) => {
  const ref = await addDoc(collection(db, 'pedidos'), {
    fecha, cliente, clienteId, renglones: renglones.map((texto) => ({ id: generarIdPesada('lin'), texto, hecha: false })),
    estado: 'pendiente', origen: 'asistente', notas: notas || '',
    creada: new Date().toISOString(), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return ref.id;
};

export const leerPedido = async (id) => {
  const s = await getDoc(doc(db, 'pedidos', id));
  return s.exists() ? { id: s.id, ...s.data() } : null;
};
export const repartosDelDia = async (fecha) => {
  const s = await getDocs(query(collection(db, 'pedidos_repartos'), where('fecha', '==', fecha)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
};
export const crearRepartoDoc = async ({ fecha, numero, descripcion }) =>
  (await addDoc(collection(db, 'pedidos_repartos'), { fecha, numero, descripcion, createdAt: serverTimestamp() })).id;
export const asignarPedidosAReparto = async (repartoId, pedidosIds) => {
  const lote = writeBatch(db);
  pedidosIds.forEach((pid) => lote.update(doc(db, 'pedidos', pid), { repartoId, updatedAt: serverTimestamp() }));
  await lote.commit();
};

export const existePersonaDeuda = async (id) => (await getDoc(doc(db, 'deudaPersonas', id))).exists();
export const agregarMovimientoDeuda = (m) => addDoc(collection(db, 'deudaMovimientos'), { ...m, createdAt: serverTimestamp() });

export const guardarContactoDoc = async ({ nombre, roles, telefono, existenteId }) => {
  if (existenteId) {
    const cambios = { activo: true, updatedAt: serverTimestamp() };
    Object.entries(roles).forEach(([rol, v]) => { if (v) cambios[`roles.${rol}`] = true; });
    if (telefono) cambios['contacto.telefono'] = telefono;
    await updateDoc(doc(db, 'contactos', existenteId), cambios);
    return { id: existenteId, creado: false };
  }
  const ref = await addDoc(collection(db, 'contactos'), {
    nombre, nombreNormalizado: normalizarNombre(nombre),
    roles: { proveedor: !!roles.proveedor, cliente: !!roles.cliente },
    alias: [], activo: true, ...(telefono ? { contacto: { telefono } } : {}),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  return { id: ref.id, creado: true };
};

// Igual que la Gestión semanal: va a la semana abierta más reciente, y si no hay, abre una.
export const agregarGastoSemana = async (gasto) => {
  const s = await getDocs(query(collection(db, 'gestion_semanal'), where('cerrada', '==', false)));
  const semanas = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => new Date(b.fechaInicio) - new Date(a.fechaInicio));
  const item = { ...gasto, timestamp: new Date().toISOString() };
  if (semanas.length) {
    await updateDoc(doc(db, 'gestion_semanal', semanas[0].id), { gastos: [...(semanas[0].gastos || []), item] });
  } else {
    await addDoc(collection(db, 'gestion_semanal'), {
      userId: 'shared', fechaInicio: new Date().toISOString(), cerrada: false,
      mercaderia: [], embutidos: [], empleados: [], adelantos: [], gastos: [item], clientesCuenta: [],
    });
  }
};

export const ultimoNumeroCheque = async () => {
  const s = await getDocs(query(collection(db, 'libroCheques'), orderBy('numero', 'desc'), limit(1)));
  return s.empty ? 0 : Number(s.docs[0].data().numero) || 0;
};
export const agregarChequeDoc = (c) => addDoc(collection(db, 'libroCheques'), { ...c, updatedAt: serverTimestamp(), createdAt: serverTimestamp() });
