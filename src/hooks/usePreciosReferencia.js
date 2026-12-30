// Precio por kg "habitual" de cada corte, calculado del historial de compras.
// Sirve para detectar errores de tipeo en el precio (un cero de más, o el número del
// campo vecino pegado dentro de "$/Kg").
//
// Referencia = mediana (no se deja arrastrar por los propios errores):
//   1) del proveedor para ese corte, si tiene al menos 3 compras con precio;
//   2) de todos los proveedores para ese corte, si hay al menos 5.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';
import { normalizarNombre } from '../utils/nombres';

/**
 * Cuántas semanas recientes se leen para armar el historial. Alcanza para precios y cortes
 * habituales y evita bajar toda la colección (el costo crecía con cada semana nueva).
 * Quedan afuera las semanas sin `fechaInicio`.
 */
export const SEMANAS_HISTORIAL = 12;

/** Un precio más de este múltiplo de la referencia se considera sospechoso. */
export const FACTOR_PRECIO_ATIPICO = 3;

const mediana = (valores) => {
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.floor(orden.length / 2)];
};

export const usePreciosReferencia = ({ activo = true } = {}) => {
  const [semanas, setSemanas] = useState([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    if (!activo) return undefined;
    const recientes = query(
      collection(db, 'gestion_semanal'),
      orderBy('fechaInicio', 'desc'),
      limit(SEMANAS_HISTORIAL)
    );
    const unsub = onSnapshot(recientes, (snap) => {
      setSemanas(snap.docs.map((d) => d.data()));
      setListo(true);
    }, () => {});
    return () => unsub();
  }, [activo]);

  const tablas = useMemo(() => {
    const porProveedorCorte = {};
    const porCorte = {};
    semanas.forEach((s) => (s.mercaderia || []).forEach((e) => {
      const claves = [];
      if (e.proveedorId) claves.push(`id:${e.proveedorId}`);
      claves.push(`n:${normalizarNombre(e.proveedor)}`);
      (e.cortes || []).forEach((c) => {
        const precio = Number(c.precioKg);
        if (!(precio > 0)) return;
        const corte = normalizarNombre(c.corte);
        (porCorte[corte] = porCorte[corte] || []).push(precio);
        claves.forEach((k) => {
          const clave = `${k}|${corte}`;
          (porProveedorCorte[clave] = porProveedorCorte[clave] || []).push(precio);
        });
      });
    }));
    const resultado = { proveedorCorte: {}, corte: {}, usoProveedor: {}, usoGlobal: {} };
    Object.entries(porProveedorCorte).forEach(([k, v]) => { if (v.length >= 3) resultado.proveedorCorte[k] = mediana(v); });
    Object.entries(porCorte).forEach(([k, v]) => { if (v.length >= 5) resultado.corte[k] = mediana(v); });

    // Cuántas veces se compró cada corte (con o sin precio): global y por proveedor.
    semanas.forEach((s) => (s.mercaderia || []).forEach((e) => {
      const claves = [];
      if (e.proveedorId) claves.push(`id:${e.proveedorId}`);
      claves.push(`n:${normalizarNombre(e.proveedor)}`);
      (e.cortes || []).forEach((c) => {
        const corte = normalizarNombre(c.corte);
        if (!corte) return;
        resultado.usoGlobal[corte] = (resultado.usoGlobal[corte] || 0) + 1;
        claves.forEach((k) => {
          const uso = (resultado.usoProveedor[k] = resultado.usoProveedor[k] || {});
          uso[corte] = (uso[corte] || 0) + 1;
        });
      });
    }));
    return resultado;
  }, [semanas]);

  /** { corteNormalizado: veces } para ese proveedor, o null si nunca se le compró nada. */
  const usoCortesDe = useCallback((proveedorId, proveedorNombre) => {
    const porId = proveedorId ? tablas.usoProveedor[`id:${proveedorId}`] : null;
    const porNombre = tablas.usoProveedor[`n:${normalizarNombre(proveedorNombre)}`];
    if (!porId && !porNombre) return null;
    const unido = { ...(porNombre || {}) };
    Object.entries(porId || {}).forEach(([k, v]) => { unido[k] = Math.max(unido[k] || 0, v); });
    return unido;
  }, [tablas]);

  /** Precio habitual del corte para ese proveedor (o null si no hay datos suficientes). */
  const referenciaPara = useCallback((proveedorId, proveedorNombre, corte) => {
    const c = normalizarNombre(corte);
    if (!c) return null;
    if (proveedorId && tablas.proveedorCorte[`id:${proveedorId}|${c}`]) return tablas.proveedorCorte[`id:${proveedorId}|${c}`];
    const porNombre = tablas.proveedorCorte[`n:${normalizarNombre(proveedorNombre)}|${c}`];
    if (porNombre) return porNombre;
    return tablas.corte[c] || null;
  }, [tablas]);

  /** Último precio por kg que se le pagó a ese proveedor por ese corte (null si nunca tuvo precio). */
  const ultimoPrecioPara = useCallback((proveedorId, proveedorNombre, corte) => {
    const c = normalizarNombre(corte);
    const n = normalizarNombre(proveedorNombre);
    if (!c) return null;
    // `semanas` viene de la más reciente a la más antigua; dentro de cada semana, la última entrada es la más nueva.
    for (const s of semanas) {
      const entradas = s.mercaderia || [];
      for (let i = entradas.length - 1; i >= 0; i--) {
        const e = entradas[i];
        const esDelProveedor = proveedorId && e.proveedorId
          ? e.proveedorId === proveedorId
          : normalizarNombre(e.proveedor) === n;
        if (!esDelProveedor) continue;
        const item = (e.cortes || []).find((x) => normalizarNombre(x.corte) === c && Number(x.precioKg) > 0);
        if (item) return Number(item.precioKg);
      }
    }
    return null;
  }, [semanas]);

  return { ultimoPrecioPara, referenciaPara, usoCortesDe, usoGlobalCortes: tablas.usoGlobal, listo };
};

