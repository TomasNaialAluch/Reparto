// Datos del mapa de reparto: zonas dibujadas (`pedidos_zonas`) y ajustes (`pedidos_config/mapa_reparto`).
import { useCallback, useEffect, useState } from 'react';
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { configMapa } from '../utils/mapaReparto';

export const useMapaReparto = () => {
  const [zonas, setZonas] = useState(null);
  const [config, setConfig] = useState(configMapa());
  const [error, setError] = useState(null);

  useEffect(() => {
    const fallo = (e) => { console.error('Error en el mapa de reparto:', e); setError(e.message); };
    const a = onSnapshot(collection(db, 'pedidos_zonas'), (s) => setZonas(s.docs.map((d) => ({ id: d.id, ...d.data() }))), fallo);
    const b = onSnapshot(doc(db, 'pedidos_config', 'mapa_reparto'), (s) => setConfig(configMapa(s.data())), fallo);
    return () => { a(); b(); };
  }, []);

  // El polígono va como texto GeoJSON: Firestore no admite listas dentro de listas.
  const crearZona = useCallback((datos) => addDoc(collection(db, 'pedidos_zonas'), {
    nombre: 'Zona nueva', color: '#6A8899', dias: [], activa: true, ...datos, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }), []);
  const cambiarZona = useCallback((id, cambios) => updateDoc(doc(db, 'pedidos_zonas', id), { ...cambios, updatedAt: serverTimestamp() }), []);
  const borrarZona = useCallback((id) => deleteDoc(doc(db, 'pedidos_zonas', id)), []);
  const guardarConfig = useCallback((cambios) => setDoc(doc(db, 'pedidos_config', 'mapa_reparto'), { ...cambios, updatedAt: serverTimestamp() }, { merge: true }), []);

  return { zonas, config, error, crearZona, cambiarZona, borrarZona, guardarConfig };
};
