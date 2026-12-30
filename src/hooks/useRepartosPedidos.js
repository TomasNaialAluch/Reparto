// Repartos de un día en Pedidos (colección `pedidos_repartos`): Reparto 1, 2, 3… con descripción opcional.
// Cada pedido guarda `repartoId`. Al borrar un reparto, sus pedidos quedan sin reparto.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import * as acciones from '../acciones/pedidos';

const COLECCION = 'pedidos_repartos';
const { cambiarDescripcion, borrarReparto, marcarListaArmada } = acciones;

export const useRepartosPedidos = (fecha) => {
  const [docs, setDocs] = useState([]);
  useEffect(() => onSnapshot(query(collection(db, COLECCION), where('fecha', '==', fecha)),
    (snap) => setDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (e) => console.error('Error al cargar los repartos del día:', e)), [fecha]);
  const repartos = useMemo(() => [...docs].sort((a, b) => (a.numero || 0) - (b.numero || 0)), [docs]);

  const crearReparto = useCallback((descripcion = '') => acciones.crearReparto(fecha, repartos, descripcion), [fecha, repartos]);

  return { repartos, crearReparto, cambiarDescripcion, borrarReparto, marcarListaArmada };
};
