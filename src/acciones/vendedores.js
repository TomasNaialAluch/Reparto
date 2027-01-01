// Vendedores (`pedidos_config/vendedores`) y de quién es cada cliente. Las reglas están en utils/vendedores.js.
import { doc, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { armarVendedores, CANALES, LA_TRINIDAD, problemaNombre } from '../utils/vendedores';
import { leerDonde, leerUno } from './lecturas';

const POR_LOTE = 400; // la base acepta hasta 500 cambios juntos

/** Todos, también los quitados (las boletas viejas los siguen nombrando). */
export const leerVendedores = async () => armarVendedores((await leerUno('pedidos_config', 'vendedores'))?.lista);

const cambiarLista = (cambio) => runTransaction(db, async (tx) => {
  const ref = doc(db, 'pedidos_config', 'vendedores');
  const lista = (await tx.get(ref)).data()?.lista || [];
  tx.set(ref, { lista: cambio(lista), updatedAt: serverTimestamp() }, { merge: true });
});
const exigirNombre = (nombre, lista, id) => {
  const problema = problemaNombre(nombre, armarVendedores(lista), id);
  if (problema) throw new Error(problema);
  return String(nombre).trim().replace(/\s+/g, ' ');
};

export const crearVendedor = async ({ nombre, mercaderia = 'trinidad', ganancia = 'negocio' }) => {
  const id = `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  await cambiarLista((lista) => [...lista, { id, nombre: exigirNombre(nombre, lista), mercaderia, ganancia }]);
  return id;
};

/** Cambia el nombre, de dónde saca la mercadería o de quién es su ganancia. Solo lo que venga. */
export const cambiarVendedor = async (id, cambios) => {
  if (id === LA_TRINIDAD.id) throw new Error('La Trinidad es la casa: no se cambia.');
  await cambiarLista((lista) => {
    if (!lista.some((v) => v.id === id)) throw new Error('Ese vendedor ya no existe.');
    return lista.map((v) => (v.id !== id ? v : {
      ...v, ...cambios, ...(cambios.nombre !== undefined ? { nombre: exigirNombre(cambios.nombre, lista, id) } : {}),
    }));
  });
};

/** Sale de la lista. Solo si no le queda ningún cliente; sus ventas de antes lo siguen nombrando. */
export const quitarVendedor = async (id) => {
  const suyos = (await leerDonde('contactos', 'vendedorId', id)).filter((c) => c.activo !== false);
  if (suyos.length) throw new Error(`Todavía tiene ${suyos.length} ${suyos.length === 1 ? 'cliente' : 'clientes'}. Pasalos a otro vendedor primero.`);
  await cambiarVendedor(id, { quitado: true });
};

const aVarios = async (ids, cambios) => {
  for (let i = 0; i < ids.length; i += POR_LOTE) {
    const lote = writeBatch(db);
    ids.slice(i, i + POR_LOTE).forEach((id) => lote.update(doc(db, 'contactos', id), { ...cambios, updatedAt: serverTimestamp() }));
    await lote.commit();
  }
};

/** Les pone vendedor a varios clientes juntos (null = sin vendedor). Las boletas que ya están hechas no cambian. */
export const ponerVendedor = (clientesIds, vendedorId) => aVarios(clientesIds, { vendedorId: vendedorId || null });

/** Por dónde compran siempre estos clientes: 'reparto' o 'local'. */
export const ponerCanal = (clientesIds, canal) => {
  if (!CANALES[canal]) return Promise.reject(new Error('El canal es Reparto o Local.'));
  return aVarios(clientesIds, { canal });
};
