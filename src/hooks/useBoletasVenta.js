// Boletas de venta (de La Trinidad hacia el cliente). Colección `boletas_venta`.
// Ver utils/boletasVenta.js para las reglas. Acá solo se habla con Firestore.
import { useEffect, useState, useCallback } from 'react';
import { collection, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase/config';
import { DIAS_REPARTOS } from './useRepartosRecientes';
import {
  anularBoleta, anularFactura, borrarBoleta, cargarKilos, crearBoletaDeVenta, editarBoleta, emitirFacturaBoletas, emitirFacturaManual,
} from '../acciones/boletas';

const COLECCION = 'boletas_venta';
const LOTE_FACTURADAS = 50;
const MAX_SIN_FACTURAR = 5000; // tope de seguridad; la lista muestra de a poco (ver BoletasTab)

export const useBoletasVenta = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Solo se traen las SIN facturar (son pocas: salen de la lista al facturarse) y, aparte, las últimas facturadas.
  // Nunca la colección entera.
  const [limiteFacturadas, setLimiteFacturadas] = useState(LOTE_FACTURADAS);
  const [sinFacturar, setSinFacturar] = useState([]);
  const [facturadas, setFacturadas] = useState([]);
  const [hayMasFacturadas, setHayMasFacturadas] = useState(false);

  useEffect(() => onSnapshot(
    query(collection(db, COLECCION), where('factura', '==', null), limit(MAX_SIN_FACTURAR)),
    (snap) => { setSinFacturar(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); setLoading(false); setError(null); },
    (err) => { console.error('Error al cargar boletas de venta:', err); setError(err.message); setLoading(false); }
  ), []);

  useEffect(() => onSnapshot(
    query(collection(db, COLECCION), orderBy('factura.fecha', 'desc'), limit(limiteFacturadas + 1)),
    (snap) => {
      setHayMasFacturadas(snap.docs.length > limiteFacturadas);
      setFacturadas(snap.docs.slice(0, limiteFacturadas).map((d) => ({ id: d.id, ...d.data() })));
    },
    (err) => console.error('Error al cargar boletas facturadas:', err)
  ), [limiteFacturadas]);

  // Todas las boletas de la misma ventana de días que los repartos que se ofrecen: así una fila de Mi Reparto
  // nunca aparece "sin facturar" si su boleta ya fue facturada.
  const [recientes, setRecientes] = useState([]);
  useEffect(() => {
    const d = new Date(); d.setDate(d.getDate() - DIAS_REPARTOS);
    const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return onSnapshot(query(collection(db, COLECCION), where('fecha', '>=', desde)),
      (snap) => setRecientes(snap.docs.map((x) => ({ id: x.id, ...x.data() }))),
      (err) => console.error('Error al cargar boletas recientes:', err));
  }, []);

  const boletas = [...new Map([...facturadas, ...recientes, ...sinFacturar].map((b) => [b.id, b])).values()];
  const verMasFacturadas = useCallback(() => setLimiteFacturadas((n) => n + LOTE_FACTURADAS), []);

  // Lo que se guarda está en src/acciones/boletas.js (lo usa también el asistente).
  return {
    boletas, loading, error, hayMasFacturadas, verMasFacturadas,
    crearBoleta: crearBoletaDeVenta, cargarKilos, editarBoleta, anularBoleta, borrarBoleta,
    emitirFactura: emitirFacturaBoletas, emitirFacturaManual, anularFactura,
  };
};
