// Arrancar las cuentas de cero. Solo AGREGA: un cierre de lo anterior, los saldos iniciales y la fecha desde la que cuentan
// (`config/arranque`). No cambia ni borra nada de lo cargado, así que deshacer es sacar lo que se agregó.
// El borrador y el registro de lo hecho están en `saldos_arranque` (solo gerentes, ver reglas).
import { collection, doc, getDoc, getDocs, limit, query, runTransaction, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { planDeArranque } from '../utils/arranque';
import { aTexto } from '../utils/copiaDatos';

const BORRADOR = () => doc(db, 'saldos_arranque', 'borrador');
const APLICADO = () => doc(db, 'saldos_arranque', 'aplicado');
const CORTE = () => doc(db, 'config', 'arranque');
const FUENTES = {
  contactos: 'contactos', semanas: 'gestion_semanal', vinculaciones: 'saldoProveedorVinculaciones', saldos: 'clientBalances',
  personas: 'deudaPersonas', movimientos: 'deudaMovimientos', repartos: 'repartos',
};
const conId = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));

/** Todo lo que hace falta para armar la lista. Se pide una vez, cuando la persona lo pide. */
export const traerDatos = async () => Object.fromEntries(await Promise.all(
  Object.entries(FUENTES).map(async ([k, c]) => [k, conId(await getDocs(collection(db, c)))]),
));

export const leerEstado = async () => {
  const [b, a] = await Promise.all([getDoc(BORRADOR()), getDoc(APLICADO())]);
  return { borrador: b.data() || null, aplicado: a.data() || null };
};

/** Guarda lo corregido de una o varias filas, sin pisar las demás. */
export const guardarCorreccion = (correcciones) => setDoc(BORRADOR(), { correcciones, updatedAt: serverTimestamp() }, { merge: true });
/** La fecha y los que se agregaron a mano. */
export const guardarBorrador = (datos) => setDoc(BORRADOR(), { ...datos, updatedAt: serverTimestamp() }, { merge: true });

const COLECCIONES_COPIA = ['contactos', 'gestion_semanal', 'clientBalances', 'saldoProveedorVinculaciones', 'TransferenciasClientes', 'deudaPersonas', 'deudaMovimientos',
  'libroCheques', 'repartos', 'boletas_venta', 'facturacion_facturas', 'facturacion_notas_credito', 'pagos_recibidos', 'pedidos', 'pesadas', 'cortes', 'listasPrecios', 'costos_cortes', 'config', 'saldos_arranque'];

/** Copia de todo lo que toca a las cuentas. No guarda nada en la base. */
export const armarCopia = async () => {
  const colecciones = {};
  for (const c of COLECCIONES_COPIA) { // de a una: son muchas y no hay apuro
    const s = await getDocs(collection(db, c));
    colecciones[c] = Object.fromEntries(s.docs.map((d) => [d.id, aTexto(d.data())]));
  }
  return { tipo: 'copia-mi-reparto', version: 1, hecha: new Date().toISOString(), colecciones };
};

/** Todo junto o nada: si algo falla, no queda a medias. */
export const arrancar = async ({ desde, filas }) => {
  const plan = planDeArranque(filas, desde);
  const creados = [];
  const nuevo = (coleccion, datos) => {
    const ref = doc(collection(db, coleccion));
    creados.push({ ref, coleccion, id: ref.id, datos: { ...datos, createdAt: serverTimestamp(), updatedAt: serverTimestamp() } });
    return ref.id;
  };
  plan.forEach(({ coleccion, datos, movimiento }) => {
    const id = nuevo(coleccion, datos);
    if (movimiento) nuevo('deudaMovimientos', { ...movimiento, personaId: id });
  });
  await runTransaction(db, async (tx) => {
    if ((await tx.get(CORTE())).data()?.desde) throw new Error('Los saldos iniciales ya están aplicados. Para volver a aplicarlos, primero hay que anularlos.');
    creados.forEach(({ ref, datos }) => tx.set(ref, datos));
    tx.set(CORTE(), { desde, updatedAt: serverTimestamp() });
    tx.set(APLICADO(), {
      desde, por: auth.currentUser?.email || '', en: serverTimestamp(),
      creados: creados.map(({ coleccion, id }) => ({ coleccion, id })),
      filas: filas.map(({ clave, nombre, sistema, monto, destino }) => ({ clave, nombre, sistema, monto, destino })),
    });
  });
  return creados.length;
};

const movimientosDe = async (personaId) => (await getDocs(query(collection(db, 'deudaMovimientos'), where('personaId', '==', personaId), limit(5)))).docs.map((d) => d.id);

/** Saca lo que agregó el arranque y vuelve a contar todo como antes. Lo que se cargó después no se toca. */
export const deshacer = () => runTransaction(db, async (tx) => {
  const a = (await tx.get(APLICADO())).data();
  if (!a) throw new Error('No hay saldos iniciales para anular.');
  // Si a una persona creada por el arranque ya le anotaron algo, se la deja (con esos movimientos).
  const quedan = new Set();
  const propios = new Set(a.creados.map((c) => c.id));
  for (const c of a.creados.filter((x) => x.coleccion === 'deudaPersonas')) {
    const movs = await movimientosDe(c.id);
    if (movs.some((id) => !propios.has(id))) quedan.add(c.id);
  }
  a.creados.filter((c) => !quedan.has(c.id)).forEach((c) => tx.delete(doc(db, c.coleccion, c.id)));
  tx.delete(CORTE());
  tx.delete(APLICADO());
  return a.creados.length - quedan.size;
});
