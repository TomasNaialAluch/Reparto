// Firebase de MENTIRA para probar Facturación en tu compu sin tocar la base real.
// Todo vive en la memoria del navegador: al recargar la página vuelve a los datos de ejemplo.
const SEMILLA = {
  contactos: [
    { id: 'k1', nombre: 'Carnicería Don Julio', nombreNormalizado: 'carniceria don julio', roles: { cliente: true }, activo: true, contacto: { direccion: 'Av. Rivadavia 4521, Caballito' }, fiscal: { tipoDoc: 'CUIT', nroDoc: '20-12345678-6', condicionIVA: 'MONOTRIBUTO', domicilioFiscal: '' }, precios: { p1: { precioKg: 10500, producto: 'Nalga' }, p2: { precioKg: 12900, producto: 'Peceto' } } },
    { id: 'k2', nombre: 'Restaurante El Parral', nombreNormalizado: 'restaurante el parral', roles: { cliente: true }, activo: true, fiscal: { tipoDoc: 'CUIT', nroDoc: '', condicionIVA: 'RESP. INSCRIPTO' }, precios: { p3: { precioKg: 9800, producto: 'Bola de lomo' } } },
    { id: 'k3', nombre: 'Lo de Marta', nombreNormalizado: 'lo de marta', roles: { cliente: true }, activo: true, fiscal: { condicionIVA: 'CONSUMIDOR FINAL' }, precios: {} },
    { id: 'k4', nombre: 'Tito', nombreNormalizado: 'tito', roles: { proveedor: true }, activo: true },
  ],
  cortes: [{ id: 'p1', nombre: 'Nalga', nombreNormalizado: 'nalga', codigoFacturacion: 1, activo: true, base: true, orden: 1, alias: ['nalga entera'] }, { id: 'p2', nombre: 'Peceto', nombreNormalizado: 'peceto', codigoFacturacion: 2, activo: true, base: true, orden: 2 }, { id: 'p3', nombre: 'Bola de lomo', nombreNormalizado: 'bola de lomo', activo: true, base: true, orden: 3 }],
  facturacion_facturas: [{ id: 'f1', numero: 126, tipo: 'Factura C', clienteNombre: 'Carnicería Don Julio', fecha: '2026-12-16T12:00:00Z', subtotal: 132300, total: 132300, ivaPct: 0, items: [{ cantidad: '9', descripcion: 'Peceto', precioUnit: 14700, prTotal: 132300 }], boletaIds: [] }],
  boletas_venta: [], facturacion_actividad: [],
  repartos: [
    { id: 'r1', date: '2026-12-19', clientes: [{ id: 'a', clientName: 'Carnicería Don Julio', billAmount: 148500 }, { id: 'b', clientName: 'Lo de Marta', billAmount: 101200 }] },
    { id: 'r2', date: '2026-12-17', clientes: [{ id: 'c', clientName: 'Restaurante El Parral', billAmount: 94800 }] },
  ],
};

// Pedidos de ejemplo para probar Pedidos > repartos (fecha: hoy, en hora local).
const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
const ped = (id, cliente, renglones, extra = {}) => ({ id, fecha: hoy, cliente, clienteId: null, estado: 'armado', origen: 'whatsapp', notas: '', creada: `${hoy}T08:${String(id.slice(1)).padStart(2, '0')}:00`, renglones: renglones.map(([texto, kg], i) => ({ id: `${id}_${i}`, texto, kg: kg || '', hecha: !!kg })), ...extra });
SEMILLA.cortes.push({ id: 'p4', nombre: 'Asado', nombreNormalizado: 'asado', activo: true, base: true, orden: 4 });
// 20 pedidos mezclados: la mayoría listos y algunos con problemas (sin ficha, sin precio, sin kilos).
const NOMBRES = ['Carnicería Don Julio', 'Restaurante El Parral', 'Lo de Marta', 'Almacén Sur', 'Pizzería Roma', 'Rotisería La Esquina', 'Parrilla Los Amigos', 'Supermercado Norte', 'Carnicería El Gaucho', 'Hotel Plaza', 'Comedor Escolar 12', 'Almacén Don Pepe', 'Rotisería Sabor', 'Carnicería La Vaquita', 'Restaurante Mar y Sierra', 'Kiosco Central', 'Parrilla El Fogón', 'Carnicería Hermanos Díaz', 'Cantina Italiana', 'Almacén La Nueva'];
const CORTES = [['nalga', 'p1', 10500], ['peceto', 'p2', 12900], ['bola de lomo', 'p3', 9800], ['asado', 'p4', 8700]];
NOMBRES.forEach((nombre, i) => {
  if (i < 3) return; // los primeros ya están en la semilla de arriba
  const conFicha = i % 5 !== 4; const conPrecios = i % 4 !== 1;
  if (conFicha) SEMILLA.contactos.push({ id: `k${10 + i}`, nombre, nombreNormalizado: nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), roles: { cliente: true }, activo: true, fiscal: { condicionIVA: 'CONSUMIDOR FINAL' }, precios: conPrecios ? Object.fromEntries(CORTES.map(([, id, pr]) => [id, { precioKg: pr, producto: id }])) : {} });
});
SEMILLA.pedidos = NOMBRES.map((nombre, i) => {
  const [t1, , ] = CORTES[i % 4]; const [t2] = CORTES[(i + 1) % 4];
  const kg1 = String(20 + i * 3); const sinKilos = i % 7 === 3;
  return ped(`p${i + 1}`, nombre, [[`${kg1} kg ${t1}`, kg1], [`${10 + i} kg ${t2}`, sinKilos ? '' : String(10 + i)]]);
});
SEMILLA.pedidos_repartos = [];

const datos = {}; const oyentes = {}; let autoId = 1;
Object.entries(SEMILLA).forEach(([c, filas]) => { datos[c] = new Map(filas.map(({ id, ...r }) => [id, structuredClone(r)])); });
const BORRAR = { __borrar: true };
const filasDe = (c) => [...(datos[c] ||= new Map())].map(([id, d]) => ({ id, data: () => structuredClone(d) }));
// Un lote avisa una sola vez, al final, como la base de verdad.
let enLote = null;
const avisar = (c) => (enLote ? enLote.add(c) : (oyentes[c] || []).forEach((cb) => cb()));
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Como la base real: borrar un campo, y sumar o sacar de una lista sin pisar el resto. */
const aplicar = (o, k, valor) => {
  if (valor?.__borrar) delete o[k];
  else if (valor?.__sumar) o[k] = valor.__sumar.reduce((l, x) => (l.some((y) => igual(x, y)) ? l : [...l, x]), o[k] || []);
  else if (valor?.__sacar) o[k] = (o[k] || []).filter((x) => !valor.__sacar.some((y) => igual(x, y)));
  else o[k] = valor;
};
const ponerRuta = (obj, ruta, valor) => {
  const partes = ruta.split('.'); let o = obj;
  partes.slice(0, -1).forEach((p) => { if (typeof o[p] !== 'object' || o[p] === null) o[p] = {}; o = o[p]; });
  aplicar(o, partes.at(-1), valor);
};
const mezclar = (o, d) => { Object.entries(d).forEach(([k, v]) => { if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !v.__borrar && !v.__sumar && !v.__sacar) { if (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) o[k] = {}; mezclar(o[k], v); } else aplicar(o, k, v); }); return o; };
const limpiar = (v) => (Array.isArray(v) ? v.map(limpiar) : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpiar(x)])) : v);

export const getFirestore = () => ({}); export const initializeFirestore = () => ({}); export const persistentLocalCache = () => ({}); export const persistentSingleTabManager = () => ({});
export const collection = (_db, nombre) => ({ __col: nombre });
export const doc = (a, nombre, id) => (a && a.__col ? { __col: a.__col, id: `d${Date.now()}${autoId++}` } : { __col: nombre, id: id || `d${Date.now()}${autoId++}` });
export const query = (c, ...r) => ({ __col: c.__col, __q: [...(c.__q || []), ...r] });
export const orderBy = (campo, dir = 'asc') => ({ t: 'o', campo, dir }); export const where = (campo, op, valor) => ({ t: 'w', campo, op, valor });
export const limit = (n) => ({ t: 'l', n }); export const startAfter = (d) => ({ t: 's', d });
const leer = (o, ruta) => ruta.split('.').reduce((x, p) => (x == null ? undefined : x[p]), o);
const ejecutar = (ref) => {
  let filas = filasDe(ref.__col); const q = ref.__q || [];
  q.filter((c) => c.t === 'w').forEach(({ campo, op, valor }) => { filas = filas.filter((f) => { const v = leer(f.data(), campo); if (v === undefined) return false; return op === '==' ? v === valor : op === 'in' ? valor.includes(v) : op === '>=' ? v >= valor : op === '<=' ? v <= valor : op === '>' ? v > valor : op === '<' ? v < valor : true; }); });
  const o = q.find((c) => c.t === 'o');
  if (o) { filas = filas.filter((f) => leer(f.data(), o.campo) !== undefined).sort((a, b) => { const x = leer(a.data(), o.campo); const y = leer(b.data(), o.campo); return (x > y ? 1 : x < y ? -1 : 0) * (o.dir === 'desc' ? -1 : 1); }); }
  const s = q.find((c) => c.t === 's'); if (s) filas = filas.slice(filas.findIndex((f) => f.id === s.d.id) + 1);
  const l = q.find((c) => c.t === 'l'); if (l) filas = filas.slice(0, l.n);
  return { docs: filas, empty: !filas.length, forEach(f) { this.docs.forEach(f); } };
};
export const getCountFromServer = async (ref) => ({ data: () => ({ count: ejecutar({ ...ref, __q: (ref.__q || []).filter((c) => c.t === 'w') }).docs.length }) });
export const count = () => ({ __agg: 'count' }); export const sum = (campo) => ({ __agg: 'sum', campo }); export const average = (campo) => ({ __agg: 'avg', campo });
export const getAggregateFromServer = async (ref, spec) => {
  const filas = ejecutar({ ...ref, __q: (ref.__q || []).filter((c) => c.t === 'w') }).docs.map((f) => f.data());
  const out = {};
  Object.entries(spec).forEach(([k, a]) => { out[k] = a.__agg === 'count' ? filas.length : filas.reduce((t, f) => t + (Number(leer(f, a.campo)) || 0), 0); });
  return { data: () => out };
};
export const serverTimestamp = () => new Date().toISOString(); export const deleteField = () => BORRAR;
export const Timestamp = { now: () => new Date(), fromDate: (d) => d };
export const increment = (n) => n; export const arrayUnion = (...a) => ({ __sumar: a }); export const arrayRemove = (...a) => ({ __sacar: a });

export const onSnapshot = (ref, ...resto) => {
  const cb = resto.find((x) => typeof x === 'function'); // las opciones son optativas
  if (ref.id && !ref.__q) { // un solo documento
    const emitir = () => { const d = (datos[ref.__col] ||= new Map()).get(ref.id); cb({ id: ref.id, exists: () => !!d, data: () => structuredClone(d) }); };
    const f = () => emitir(); (oyentes[ref.__col] ||= new Set()).add(f); setTimeout(emitir, 0);
    return () => oyentes[ref.__col].delete(f);
  }
  const f = () => cb(ejecutar(ref));
  (oyentes[ref.__col] ||= new Set()).add(f);
  setTimeout(f, 0);
  return () => oyentes[ref.__col].delete(f);
};
export const getDocs = async (ref) => ejecutar(ref);
export const getDoc = async (ref) => { const d = (datos[ref.__col] ||= new Map()).get(ref.id); return { id: ref.id, exists: () => !!d, data: () => structuredClone(d) }; };
export const addDoc = async (ref, d) => { const id = `d${Date.now()}${autoId++}`; (datos[ref.__col] ||= new Map()).set(id, limpiar(d)); avisar(ref.__col); return { id }; };
export const setDoc = async (ref, d, op) => { const m = (datos[ref.__col] ||= new Map()); m.set(ref.id, mezclar(op?.merge ? (m.get(ref.id) || {}) : {}, limpiar(d))); avisar(ref.__col); };
export const updateDoc = async (ref, cambios) => { const m = datos[ref.__col]; const d = m?.get(ref.id); if (!d) throw new Error('No existe'); Object.entries(cambios).forEach(([k, v]) => ponerRuta(d, k, limpiar(v))); avisar(ref.__col); };
export const deleteDoc = async (ref) => { datos[ref.__col]?.delete(ref.id); avisar(ref.__col); };
export const writeBatch = () => { const ops = []; return { set: (r, d, o) => ops.push(() => setDoc(r, d, o)), update: (r, d) => ops.push(() => updateDoc(r, d)), delete: (r) => ops.push(() => deleteDoc(r)), commit: async () => {
  enLote = new Set();
  const hechas = ops.map((f) => f()); // cada una escribe al llamarla
  try { await Promise.all(hechas); } finally { const c = enLote; enLote = null; c.forEach(avisar); }
} }; };
export const runTransaction = async (_db, fn) => {
  const escrituras = [];
  const tx = {
    get: async (r) => getDoc(r),
    set: (r, d, o) => escrituras.push(() => setDoc(r, d, o)),
    update: (r, d) => escrituras.push(() => updateDoc(r, d)),
    delete: (r) => escrituras.push(() => deleteDoc(r)),
  };
  const res = await fn(tx);
  for (const f of escrituras) await f();
  return res;
};

// "Auth", "app" y "functions" de mentira
export const initializeApp = () => ({});
export const getAuth = () => ({ currentUser: { displayName: 'Tomás (demo)', email: 'demo@local' }, settings: {}, languageCode: 'es' });
export const signInAnonymously = async () => ({}); export class GoogleAuthProvider {} export const signInWithPopup = async () => ({});
export const onAuthStateChanged = () => () => {}; export const signOut = async () => {};
export const connectFirestoreEmulator = () => {}; export const connectAuthEmulator = () => {};
export const getFunctions = () => ({}); export const connectFunctionsEmulator = () => {}; // Una demo puede contestar por el servidor con window.__demoFunciones = { nombre: (datos) => respuesta }.
export const httpsCallable = (_f, nombre) => async (d) => ({ data: (await (globalThis.__demoFunciones?.[nombre] || globalThis.__funciones?.[nombre])?.(d || {})) ?? {} });
export const getStorage = () => ({}); export const ref = () => ({}); export const uploadBytes = async () => ({}); export const getDownloadURL = async () => '';
// Para pruebas de mucho volumen: carga filas de golpe y avisa a quienes escuchan.
export const sembrar = (coleccion, filas) => { const m = (datos[coleccion] ||= new Map()); filas.forEach(({ id, ...r }) => m.set(id, r)); avisar(coleccion); };
if (typeof window !== 'undefined') window.__demoDatos = datos; // para las pruebas automáticas
