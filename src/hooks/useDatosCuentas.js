// Suscripción de solo lectura a lo necesario para calcular la cuenta de los contactos:
// semanas (compras y marcas de pago), vinculaciones de saldo a favor, saldos de clientes
// (ventas) y las colecciones donde la misma persona puede aparecer por nombre.
// Solo se usa en las pantallas que muestran cuentas (no corre en el resto de la app).
import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useCorteSaldos } from './useCorteSaldos';

const FUENTES = {
  semanas: 'gestion_semanal',
  vinculaciones: 'saldoProveedorVinculaciones',
  saldos: 'clientBalances',
  facturas: 'facturacion_facturas',
  personas: 'deudaPersonas',
  movimientos: 'deudaMovimientos',
  cheques: 'libroCheques',
};

// `conFacturas: false` deja afuera las facturas: es la colección que más crece y solo hace falta
// al abrir una ficha, así que la pantalla la pide recién entonces (ver Contactos).
export const useDatosCuentas = (activo = true, { conFacturas = true } = {}) => {
  const corte = useCorteSaldos();
  const [datos, setDatos] = useState({});
  const fuentes = Object.entries(FUENTES).filter(([clave]) => conFacturas || clave !== 'facturas');
  const [pendientes, setPendientes] = useState(fuentes.length);

  useEffect(() => {
    if (!activo) return undefined;
    setPendientes(fuentes.length);
    const cierres = fuentes.map(([clave, coleccion]) => {
      let primera = true;
      const terminar = () => { if (primera) { primera = false; setPendientes((n) => n - 1); } };
      return onSnapshot(
        collection(db, coleccion),
        (snap) => {
          setDatos((prev) => ({ ...prev, [clave]: snap.docs.map((d) => ({ id: d.id, ...d.data() })) }));
          terminar();
        },
        () => terminar()
      );
    });
    return () => cierres.forEach((c) => c());
  }, [activo, conFacturas]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    semanas: datos.semanas || [],
    vinculaciones: datos.vinculaciones || [],
    saldos: datos.saldos || [],
    facturas: datos.facturas || [],
    personas: datos.personas || [],
    movimientos: datos.movimientos || [],
    cheques: datos.cheques || [],
    desde: corte.desde,
    loading: pendientes > 0 || corte.loading,
  };
};

