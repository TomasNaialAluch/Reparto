// El monitor del negocio. Las órdenes pasan por la base (`pantallas/monitor`): se manda desde cualquier lado, también el celular.
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  COLECCION_PANTALLAS, ID_MONITOR, ID_PRESENCIA, monitorAbierto, ordenApagada, ordenBoleta, ordenPlanta, ordenPublicidad,
} from '../utils/ordenPantalla';
import { boletaParaPantalla } from '../utils/pantallaNegocio';

const CERRADA = 'La pantalla del negocio no está abierta, así que no se mostró. Hay que abrirla en la computadora del local: Herramientas > Pantalla del negocio.';

const mandar = (orden) => setDoc(doc(db, COLECCION_PANTALLAS, ID_MONITOR), orden);

export const estaAbierta = async () => {
  const s = await getDoc(doc(db, COLECCION_PANTALLAS, ID_PRESENCIA));
  return s.exists() && monitorAbierto(s.data());
};

/** Con el monitor cerrado no se manda: aparecería después, con otro cliente adelante. */
export const mostrarBoleta = async (boleta, { leer = true, conSaldo = false } = {}) => {
  if (!(await estaAbierta())) throw new Error(CERRADA);
  await mandar(ordenBoleta(boletaParaPantalla(boleta, { conSaldo }), { leer }));
};

/** que: { mostrar: 'pedidos' | 'repartos' | 'publicidad' | 'apagada', fecha, repartoId, pedidosIds }. */
export const cambiarPantalla = ({ mostrar, ...que }) => mandar(
  mostrar === 'apagada' ? ordenApagada()
    : mostrar === 'publicidad' ? ordenPublicidad()
      : ordenPlanta({ ...que, vista: mostrar }),
);

/** Las noticias del día que se sacaron de la publicidad (ids). Alcanza con guardar las últimas. */
export const guardarNoticiasSacadas = (ids) => setDoc(doc(db, 'pantalla_publicidad', 'ocultas'), { ids: ids.slice(-40) });

/** Cambia ajustes del monitor desde cualquier lado: { volumen, vozPublicidad, cadaMin, precios, parte_clima… }. Ver utils/pantallaRemota.js. */
export const ajustarPantalla = (cambios) => {
  const en = Date.now();
  return setDoc(doc(db, 'pantalla_publicidad', 'ajustes'), Object.fromEntries(Object.entries(cambios).map(([k, valor]) => [k, { valor, en }])), { merge: true });
};

/** Lo manda solo el monitor, mientras está abierto. */
export const avisarPresencia = () => setDoc(doc(db, COLECCION_PANTALLAS, ID_PRESENCIA), { vistaEn: serverTimestamp() });
