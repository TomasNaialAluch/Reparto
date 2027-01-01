// Lo que hace falta para la cuenta de ganancias. Se pide una vez por período (no queda escuchando) y se guarda mientras la pantalla esté abierta.
import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { sumarDias } from '../utils/ganancias';

const DIAS_COSTO = 90; // para saber el costo de un corte que no se compró esta semana
const lista = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
const entre = (coleccion, campo, desde, hasta) => getDocs(query(collection(db, coleccion), where(campo, '>=', desde), where(campo, '<', hasta))).then(lista);

const pedir = async ({ desde, hasta }) => {
  const [boletas, repartos, semanas, manuales] = await Promise.all([
    entre('boletas_venta', 'fecha', desde, hasta),
    entre('repartos', 'date', desde, hasta),
    entre('gestion_semanal', 'fechaInicio', sumarDias(desde, -DIAS_COSTO), sumarDias(hasta, 1)),
    getDocs(collection(db, 'costos_cortes')).then(lista),
  ]);
  return { boletas, repartos, semanas, manuales };
};

/** `rango`: { desde, hasta }, o null para no pedir nada todavía. */
export const useGanancias = (rango) => {
  const guardado = useRef(new Map());
  const [estado, setEstado] = useState({ clave: '', datos: null, error: '' });
  const [vuelta, setVuelta] = useState(0);
  const { desde, hasta } = rango || {};
  const clave = desde ? `${desde}|${hasta}` : '';
  useEffect(() => {
    if (!clave) return undefined;
    let vigente = true;
    const promesa = guardado.current.get(clave) || pedir({ desde, hasta });
    guardado.current.set(clave, promesa);
    promesa.then((datos) => vigente && setEstado({ clave, datos, error: '' }), (e) => {
      console.error('Ganancias:', e); guardado.current.delete(clave);
      if (vigente) setEstado({ clave, datos: null, error: 'No se pudo traer la información. Probá de nuevo.' });
    });
    return () => { vigente = false; };
  }, [clave, desde, hasta, vuelta]);
  const recargar = useCallback(() => { guardado.current.clear(); setVuelta((n) => n + 1); }, []);
  const alDia = estado.clave === clave;
  return { datos: alDia ? estado.datos : null, error: alDia ? estado.error : '', cargando: Boolean(clave) && !alDia, recargar };
};
