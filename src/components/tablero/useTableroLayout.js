import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase/config';
import {
  celdaLibreCercana,
  posicionesPorDefecto,
  reconciliarGrupos,
} from './tableroUtils';

const REF = () => doc(db, 'home_config', 'tablero');
const LS_KEY = 'mireparto_tablero_v1';

// Quita posiciones de fichas que ya no existen y agrega las nuevas en una celda libre
function normalizar(positions, keys) {
  const defecto = posicionesPorDefecto(keys);
  const out = {};
  keys.forEach((k) => {
    const p = positions?.[k];
    const valida = p && Number.isInteger(p.c) && Number.isInteger(p.r);
    out[k] = valida ? p : defecto[k];
  });
  return out;
}

export default function useTableroLayout(keys) {
  const clavesRef = useRef(keys);
  const [estado, setEstado] = useState(() => {
    let guardado = null;
    try {
      guardado = JSON.parse(localStorage.getItem(LS_KEY));
    } catch {
      /* sin localStorage */
    }
    const positions = normalizar(guardado?.positions, keys);
    return { positions, grupos: reconciliarGrupos(positions, guardado?.grupos) };
  });
  const [listo, setListo] = useState(false);
  const timer = useRef(null);
  const cargado = useRef(false);

  // Carga inicial desde Firestore (si falla, queda lo de localStorage / por defecto)
  useEffect(() => {
    let vivo = true;
    getDoc(REF())
      .then((snap) => {
        if (!vivo || !snap.exists()) return;
        const data = snap.data();
        const positions = normalizar(data.positions, clavesRef.current);
        setEstado({ positions, grupos: reconciliarGrupos(positions, data.grupos) });
      })
      .catch((e) => console.warn('Tablero: no se pudo leer Firestore', e.message))
      .finally(() => {
        if (vivo) {
          cargado.current = true;
          setListo(true);
        }
      });
    return () => {
      vivo = false;
    };
  }, []);

  // Guardado con debounce
  useEffect(() => {
    if (!cargado.current) return undefined;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(estado));
    } catch {
      /* ignorar */
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setDoc(REF(), { ...estado, updatedAt: serverTimestamp() }).catch((e) =>
        console.warn('Tablero: no se pudo guardar en Firestore', e.message)
      );
    }, 700);
    return () => clearTimeout(timer.current);
  }, [estado]);

  const mover = useCallback((key, c, r) => {
    setEstado((prev) => {
      const libre = celdaLibreCercana(c, r, prev.positions, key);
      const positions = { ...prev.positions, [key]: libre };
      return { positions, grupos: reconciliarGrupos(positions, prev.grupos) };
    });
  }, []);

  const setTitulo = useCallback((id, titulo) => {
    setEstado((prev) => ({
      ...prev,
      grupos: prev.grupos.map((g) => (g.id === id ? { ...g, titulo } : g)),
    }));
  }, []);

  const reset = useCallback(() => {
    const positions = posicionesPorDefecto(clavesRef.current);
    setEstado({ positions, grupos: [] });
  }, []);

  return { positions: estado.positions, grupos: estado.grupos, mover, setTitulo, reset, listo };
}
