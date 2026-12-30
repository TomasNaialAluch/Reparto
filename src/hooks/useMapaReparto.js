// Datos del mapa de reparto: zonas dibujadas (`pedidos_zonas`) y ajustes (`pedidos_config/mapa_reparto`).
import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { borrarZona, cambiarZona, crearZona, guardarMapa } from '../acciones/zonas';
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

  return { zonas, config, error, crearZona, cambiarZona, borrarZona, guardarConfig: guardarMapa };
};
