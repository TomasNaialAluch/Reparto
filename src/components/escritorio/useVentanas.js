import { useCallback, useRef, useState } from 'react';

const ANCHO = 900;
const ALTO = 580;

// Estado de las ventanas abiertas: foco (z-index), minimizar, maximizar y cerrar.
export default function useVentanas(areaRef) {
  const [ventanas, setVentanas] = useState([]);
  const [activaId, setActivaId] = useState(null);
  const zTop = useRef(10);
  const contador = useRef(0);
  const ventanasRef = useRef([]);
  const activaRef = useRef(null);

  // opciones.detras: abre/restaura la ventana sin quitarle el foco a la activa (la deja justo atrás).
  // Lo usa el chat para abrir pantallas sin taparse a sí mismo.
  const abrir = useCallback(
    (app, opciones = {}) => {
      const activa = ventanasRef.current.find((v) => v.id === activaRef.current);
      const detras = !!opciones.detras && !!activa;
      zTop.current += 1;
      const z = detras ? activa.z - 1 : zTop.current;
      const existente = ventanasRef.current.find((v) => v.path === app.path);
      if (existente) {
        setVentanas((prev) => prev.map((v) => (v.id === existente.id ? { ...v, minimizada: false, z } : v)));
        if (!detras) setActivaId(existente.id);
        return;
      }
      const a = areaRef.current?.getBoundingClientRect();
      const anchoArea = a?.width ?? 1200;
      const w = Math.min(app.tam?.w ?? ANCHO, anchoArea - 40);
      const h = Math.min(app.tam?.h ?? ALTO, (a?.height ?? 700) - 30);
      const n = contador.current++ % 8;
      const id = `v${Date.now()}-${n}`;
      const x = app.derecha ? Math.max(0, anchoArea - w - 24) : 110 + n * 28;
      const y = app.derecha ? 16 : 16 + n * 26;
      setVentanas((prev) => [
        ...prev,
        { id, path: app.path, titulo: app.label, z, minimizada: false, maximizada: false, rect: { x, y, w, h } },
      ]);
      if (!detras) setActivaId(id);
    },
    [areaRef]
  );

  const enfocar = useCallback((id) => {
    zTop.current += 1;
    const z = zTop.current;
    setVentanas((prev) => prev.map((v) => (v.id === id ? { ...v, z } : v)));
    setActivaId(id);
  }, []);

  const cerrar = useCallback((id) => {
    setVentanas((prev) => prev.filter((v) => v.id !== id));
    setActivaId((a) => (a === id ? null : a));
  }, []);

  const minimizar = useCallback((id) => {
    setVentanas((prev) => prev.map((v) => (v.id === id ? { ...v, minimizada: true } : v)));
    setActivaId((a) => (a === id ? null : a));
  }, []);

  const alternarMax = useCallback((id) => {
    setVentanas((prev) => prev.map((v) => (v.id === id ? { ...v, maximizada: !v.maximizada } : v)));
  }, []);

  // Clic en la barra de tareas: restaura, enfoca o minimiza según el estado
  const alternarDesdeBarra = useCallback(
    (id) => {
      const v = ventanas.find((x) => x.id === id);
      if (!v) return;
      if (v.minimizada) {
        zTop.current += 1;
        const z = zTop.current;
        setVentanas((prev) => prev.map((x) => (x.id === id ? { ...x, minimizada: false, z } : x)));
        setActivaId(id);
      } else if (activaId === id) {
        minimizar(id);
      } else {
        enfocar(id);
      }
    },
    [ventanas, activaId, minimizar, enfocar]
  );

  const minimizarTodas = useCallback(() => {
    setVentanas((prev) => prev.map((v) => ({ ...v, minimizada: true })));
    setActivaId(null);
  }, []);

  ventanasRef.current = ventanas;
  activaRef.current = activaId;

  return { ventanas, activaId, abrir, enfocar, cerrar, minimizar, alternarMax, alternarDesdeBarra, minimizarTodas };
}
