// Copia completa de la base en un archivo, y vuelta atrás desde una copia.
//   node scripts/copia.mjs copiar  copia-2027-01-04.json --proyecto <id>
//   node scripts/copia.mjs volver  copia-2027-01-04.json --proyecto <id> [--solo clientBalances,deudaMovimientos] [--escribir]
// "volver" sin --escribir solo dice qué cambiaría. Nunca borra: lo que está en la base y no en la copia se lista y queda.
// La base de verdad pide además --base-real. Hace falta permiso de Google en esta compu (gcloud auth application-default login).
// La copia tiene datos de clientes: no se sube a GitHub (.gitignore ya la deja afuera).
import { readFileSync, writeFileSync } from 'node:fs';
import { getApps, initializeApp } from '../functions/node_modules/firebase-admin/lib/esm/app/index.js';
import { GeoPoint, getFirestore, Timestamp } from '../functions/node_modules/firebase-admin/lib/esm/firestore/index.js';
import { aTexto, deTexto, iguales } from '../src/utils/copiaDatos.js';

const REAL = 'mireparto-14d64';
const crear = { fecha: (s, n) => new Timestamp(s, n), lugar: (a, b) => new GeoPoint(a, b) };

/** { 'contactos/abc': datos, 'pedidos_conversaciones/x/mensajes/y': datos } */
export const copiar = async (db) => {
  const docs = {};
  const recorrer = async (coleccion) => {
    (await coleccion.get()).docs.forEach((d) => { docs[d.ref.path] = aTexto(d.data()); });
    const refs = await coleccion.listDocuments(); // también los que solo existen por lo que tienen adentro
    for (let i = 0; i < refs.length; i += 50) await Promise.all(refs.slice(i, i + 50).map(async (ref) => { for (const sub of await ref.listCollections()) await recorrer(sub); }));
  };
  for (const c of await db.listCollections()) await recorrer(c);
  return { tipo: 'copia-mi-reparto', version: 1, hecha: new Date().toISOString(), docs };
};

/** Las dos copias (la de la pantalla, por colección, y la completa, por ruta) se leen igual. */
export const documentosDe = (copia) => copia.docs || Object.fromEntries(Object.entries(copia.colecciones).flatMap(([c, ds]) => Object.entries(ds).map(([id, v]) => [`${c}/${id}`, v])));

export const volver = async (db, copia, { solo = null, escribir = false } = {}) => {
  const docs = Object.entries(documentosDe(copia)).filter(([ruta]) => !solo || solo.includes(ruta.split('/')[0]));
  const r = { iguales: 0, distintos: [], faltan: [], deMas: [] };
  for (const [ruta, datos] of docs) {
    const d = await db.doc(ruta).get();
    if (!d.exists) r.faltan.push(ruta); else if (iguales(aTexto(d.data()), datos)) r.iguales += 1; else r.distintos.push(ruta);
  }
  const rutas = new Set(docs.map(([ruta]) => ruta));
  for (const c of new Set([...rutas].map((x) => x.split('/').slice(0, -1).join('/')))) (await db.collection(c).listDocuments()).forEach((x) => { if (!rutas.has(x.path)) r.deMas.push(x.path); });
  if (escribir) {
    const pendientes = [...r.distintos, ...r.faltan];
    for (let i = 0; i < pendientes.length; i += 200) {
      const lote = db.batch();
      pendientes.slice(i, i + 200).forEach((ruta) => lote.set(db.doc(ruta), deTexto(documentosDe(copia)[ruta], crear)));
      await lote.commit();
    }
  }
  return r;
};

if (process.argv[1]?.endsWith('copia.mjs')) {
  const [, , que, archivo, ...resto] = process.argv;
  const opcion = (n) => { const i = resto.indexOf(`--${n}`); return i < 0 ? null : resto[i + 1]; };
  const proyecto = opcion('proyecto');
  const salir = (t) => { console.error(t); process.exit(1); };
  if (!['copiar', 'volver'].includes(que) || !archivo || !proyecto) salir('Uso: node scripts/copia.mjs copiar|volver <archivo.json> --proyecto <id> [--solo a,b] [--escribir] [--base-real]');
  if (proyecto === REAL && !resto.includes('--base-real')) salir('Esa es la base de verdad: agregá --base-real si es lo que querés.');
  if (proyecto.startsWith('demo-')) process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
  if (!getApps().length) initializeApp({ projectId: proyecto });
  const db = getFirestore();
  if (que === 'copiar') {
    const copia = await copiar(db);
    writeFileSync(archivo, JSON.stringify(copia), { flag: 'wx' }); // no pisa otra copia
    console.log(`Copiados ${Object.keys(copia.docs).length} documentos en ${archivo}`);
  } else {
    const escribir = resto.includes('--escribir');
    const r = await volver(db, JSON.parse(readFileSync(archivo, 'utf8')), { solo: opcion('solo')?.split(','), escribir });
    console.log(`Iguales: ${r.iguales}. Distintos: ${r.distintos.length}. Faltan: ${r.faltan.length}. ${escribir ? 'Escritos.' : 'No se escribió nada (falta --escribir).'}`);
    [...r.distintos, ...r.faltan].slice(0, 40).forEach((x) => console.log('  ', x));
    if (r.deMas.length) { console.log(`En la base y no en la copia: ${r.deMas.length}. Quedan como están.`); r.deMas.slice(0, 40).forEach((x) => console.log('  ', x)); }
  }
  process.exit(0);
}
