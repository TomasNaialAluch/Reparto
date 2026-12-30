// Carga datos de mentira en la base de PRUEBA (borra lo que haya). Uso: npm run prueba:datos
// Por defecto usa la base que corre en esta compu. Con PROYECTO=<id> usa un proyecto de Firebase aparte (hay que tener
// permiso ahí). La base real no se puede usar: se corta.
import { getAuth } from '../functions/node_modules/firebase-admin/lib/esm/auth/index.js';
import { getApps, initializeApp } from '../functions/node_modules/firebase-admin/lib/esm/app/index.js';
import { getFirestore } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';

const proyecto = process.env.PROYECTO || 'demo-prueba';
if (proyecto === 'mireparto-14d64') { console.error('Esa es la base real. No se toca.'); process.exit(1); }
if (proyecto.startsWith('demo-')) {
  process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
  process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
} else if (process.env.CLAVE_PRUEBA?.length < 8 || !process.env.CLAVE_PRUEBA) {
  // En un proyecto que está en internet, la clave no puede ser la que está escrita acá (el repositorio es público).
  console.error('Falta CLAVE_PRUEBA: la clave de los usuarios de prueba, de 8 letras o más.'); process.exit(1);
}
if (!getApps().length) initializeApp({ projectId: proyecto });
const db = getFirestore();
export const CLAVE = process.env.CLAVE_PRUEBA || 'prueba1234';

export const hoy = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const diaSemana = new Date(`${hoy}T12:00:00Z`).getUTCDay();

export const EQUIPO = [
  ['gerente', 'Gerente de prueba', ['gerente']], ['operario', 'Operario de prueba', ['kilos']], ['chofer', 'Chofer de prueba', ['chofer']],
  ['factura', 'Facturación de prueba', ['facturar']], ['reparto', 'Reparto de prueba', ['reparto']],
];
export const CLIENTES = [['ana', 'Carnicería Ana', 'c-ana'], ['beto', 'Parrilla Beto', 'c-beto']];
const CORTES = [['bondiola', 'Bondiola', 9000], ['carre', 'Carré', 7500], ['pechito', 'Pechito', 8000], ['matambre', 'Matambre', 11000]];

const contacto = (nombre, direccion, lat, lng, telefono) => ({
  nombre, nombreNormalizado: nombre.toLowerCase(), activo: true, roles: { cliente: true, proveedor: false },
  contacto: { direccion, telefono, ubicacion: { lat, lng } },
  precios: Object.fromEntries(CORTES.map(([id, producto, precioKg]) => [id, { producto, precioKg }])),
});
const renglon = (id, texto, kg = '') => ({ id, texto, kg, hecha: !!kg });
const pedido = (cliente, clienteId, renglones, mas = {}) => ({ fecha: hoy, cliente, clienteId, estado: 'pendiente', repartoId: 'reparto-hoy', renglones, creada: new Date().toISOString(), ...mas });

export const cargar = async () => {
  for (const c of await db.listCollections()) await db.recursiveDelete(c);
  const { users } = await getAuth().listUsers(1000);
  if (users.length) await getAuth().deleteUsers(users.map((u) => u.uid));

  const lote = db.batch();
  const poner = (ruta, datos) => lote.set(db.doc(ruta), datos);
  for (const [u, nombre, permisos] of EQUIPO) {
    const mail = `${u}@equipo.latrinidad.invalid`;
    await getAuth().createUser({ email: mail, password: CLAVE, emailVerified: true, displayName: nombre });
    poner(`equipo/${mail}`, { nombre, permisos, horario: null, activo: true });
  }
  CORTES.forEach(([id, nombre, precioKg], i) => {
    poner(`cortes/${id}`, { nombre, nombreNormalizado: nombre.toLowerCase(), activo: true, codigoFacturacion: i + 1 });
    poner(`pedidos_precios/${id}`, { corte: nombre, precioKg, disponible: true, actualizado: hoy });
  });
  // Teléfonos inventados: no son de nadie.
  poner('contactos/c-ana', contacto('Carnicería Ana', 'Calle Falsa 123', -34.655, -58.505, '11 5555-0101'));
  poner('contactos/c-beto', contacto('Parrilla Beto', 'Avenida Inventada 456', -34.662, -58.512, '11 5555-0102'));
  poner('contactos/c-sin', contacto('Almacén Sin Cuenta', 'Pasaje Prueba 7', -34.668, -58.52, '11 5555-0103'));
  for (const [u, local, clienteId] of CLIENTES) {
    await getAuth().createUser({ uid: u, email: `${u}@ejemplo.com`, password: CLAVE, emailVerified: true });
    poner(`clientes_cuentas/${u}`, {
      nombre: `${u[0].toUpperCase()}${u.slice(1)} de Prueba`, local, direccion: 'Calle Falsa 123', telefono: '11 5555-0101', email: `${u}@ejemplo.com`, emailVerificado: true,
      estado: 'vinculada', clienteId, clienteNombre: local, creada: new Date().toISOString(),
    });
  }
  // Una cuenta nueva, sin vincular: para probar "Cuentas de clientes".
  await getAuth().createUser({ uid: 'nueva', email: 'nueva@ejemplo.com', password: CLAVE, emailVerified: true });
  poner('clientes_cuentas/nueva', { nombre: 'Nueva de Prueba', local: 'Almacén Sin Cuenta', direccion: 'Pasaje Prueba 7', telefono: '11 5555-0103', email: 'nueva@ejemplo.com', emailVerificado: true, estado: 'pendiente', clienteId: null, creada: new Date().toISOString() });

  poner('pedidos_repartos/reparto-hoy', { fecha: hoy, numero: 1, descripcion: 'Prueba' });
  poner(`pedidos_recorridos/semana-${diaSemana}`, { dia: diaSemana, paradas: [
    { id: 'c-ana', tipo: 'cliente', nombre: 'Carnicería Ana', detalle: 'Calle Falsa 123', lat: -34.655, lng: -58.505 },
    { id: 'c-beto', tipo: 'cliente', nombre: 'Parrilla Beto', detalle: 'Avenida Inventada 456', lat: -34.662, lng: -58.512 },
    { id: 'c-sin', tipo: 'cliente', nombre: 'Almacén Sin Cuenta', detalle: 'Pasaje Prueba 7', lat: -34.668, lng: -58.52 },
  ] });
  poner('pedidos/p-ana', pedido('Carnicería Ana', 'c-ana', [renglon('a1', '20 kg Bondiola'), renglon('a2', '10 kg Pechito')]));
  poner('pedidos/p-beto', pedido('Parrilla Beto', 'c-beto', [renglon('b1', '15 kg Matambre', '15')]));
  poner('pedidos/p-sin', pedido('Almacén Sin Cuenta', 'c-sin', [renglon('s1', '8 kg Carré', '8')]));
  await lote.commit();
};

if (process.argv[1]?.endsWith('datos.mjs')) {
  await cargar();
  console.log(`Listo. Datos de mentira en ${proyecto}. Usuarios: ${EQUIPO.map((e) => e[0]).join(', ')}. Clientes: ana@ejemplo.com, beto@ejemplo.com, nueva@ejemplo.com.`);
  process.exit(0);
}
