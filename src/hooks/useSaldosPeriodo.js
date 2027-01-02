// Saldos de proveedores guardados, solo los del período que se está mirando (la base filtra por fecha).
// Antes se bajaba la colección entera y se filtraba en pantalla.
import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';
import { crearSaldo, editarSaldo, eliminarSaldo } from '../acciones/saldos';
import { getLocalDateString } from '../utils/date';
import { leerCorte } from './useCorteSaldos';
import { cuentaDesde } from '../utils/corteSaldos';

const COLECCION = 'clientBalances';
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Desde y hasta (inclusive, 'YYYY-MM-DD') de cada filtro de período. */
export const rangoDelPeriodo = (filtro, mesElegido) => {
  const hoy = new Date();
  switch (filtro) {
    case 'hoy': return [getLocalDateString(), getLocalDateString()];
    case 'semana': {
      const ini = new Date(hoy); ini.setDate(hoy.getDate() - hoy.getDay());
      const fin = new Date(ini.getTime() + 6 * 86400000);
      return [ymd(ini), ymd(fin)];
    }
    case 'mes': { const m = hoy.toISOString().slice(0, 7); return [`${m}-01`, `${m}-31`]; }
    case 'año': { const a = String(hoy.getFullYear()); return [`${a}-01-01`, `${a}-12-31`]; }
    default: return [`${mesElegido}-01`, `${mesElegido}-31`];
  }
};

export const useSaldosPeriodo = (filtro, mesElegido) => {
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [desde, hasta] = rangoDelPeriodo(filtro, mesElegido);

  useEffect(() => {
    setLoading(true);
    const q = query(collection(db, COLECCION), where('date', '>=', desde), where('date', '<=', hasta));
    return onSnapshot(q, (snap) => {
      setBalances(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(b.date).localeCompare(String(a.date))));
      setLoading(false); setError(null);
    }, (e) => { console.error(e); setError(e.message); setLoading(false); });
  }, [desde, hasta]);

  return { balances, loading, error, addClientBalance: crearSaldo, updateBalance: editarSaldo, deleteBalance: eliminarSaldo };
};

/** Últimos saldos de UN proveedor (por vínculo o por nombre exacto), sin bajar los de los demás ni los de antes de arrancar de cero. */
export const buscarSaldosDeProveedor = async (nombre, contactoId) => {
  const consultas = [getDocs(query(collection(db, COLECCION), where('clientName', '==', nombre)))];
  if (contactoId) consultas.push(getDocs(query(collection(db, COLECCION), where('contactoId', '==', contactoId))));
  const mapa = new Map();
  const [desde, ...listas] = await Promise.all([leerCorte(), ...consultas]);
  listas.forEach((s) => s.docs.forEach((d) => mapa.set(d.id, { id: d.id, ...d.data() })));
  return [...mapa.values()].filter((s) => cuentaDesde(s.date, desde)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3);
};
