// Estado de la conexión con WhatsApp: proveedor elegido y checklist de pasos hechos.
// Un solo documento (`pedidos_config/whatsapp`), para llevar el avance del trámite con Meta/Twilio.
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { guardarConexion } from '../acciones/bot';

const REF = () => doc(db, 'pedidos_config', 'whatsapp');
const marcarPaso = (clave, hecho) => guardarConexion({ pasos: { [clave]: hecho } });

export const usePedidosConfig = () => {
  const [config, setConfig] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      REF(),
      (snap) => {
        setConfig(snap.exists() ? snap.data() : {});
        setLoading(false);
      },
      (err) => {
        console.error('Error al cargar la configuración de WhatsApp:', err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { config, loading, guardar: guardarConexion, marcarPaso };
};
