// Aviso de pedidos que entraron por el chat de la web y están anotados para otro día
// (por ejemplo, uno hecho el sábado a la tarde va al lunes). Tocarlo lleva a ese día.
import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { fechaLarga } from '../../utils/pesadas';

/** [{ fecha, cantidad }] de los pedidos web pendientes de hoy en adelante, sin contar el día en pantalla. */
const usePedidosWebDeOtrosDias = (hoy, fecha) => {
  const [docs, setDocs] = useState([]);

  useEffect(() => {
    const q = query(collection(db, 'pedidos'), where('fecha', '>=', hoy));
    return onSnapshot(
      q,
      (snap) => setDocs(snap.docs.map((d) => d.data())),
      (err) => console.error('Error al cargar los pedidos web:', err)
    );
  }, [hoy]);

  const porDia = {};
  docs
    .filter((p) => ['web', 'whatsapp'].includes(p.origen) && p.estado === 'pendiente' && p.fecha !== fecha)
    .forEach((p) => { porDia[p.fecha] = (porDia[p.fecha] || 0) + 1; });
  return Object.keys(porDia).sort().map((dia) => ({ fecha: dia, cantidad: porDia[dia] }));
};

const AvisoPedidosWeb = ({ hoy, fecha, onIr }) => {
  const dias = usePedidosWebDeOtrosDias(hoy, fecha);
  if (dias.length === 0) return null;

  return (
    <div role="status" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
      {dias.map((d) => (
        <button
          key={d.fecha}
          type="button"
          onClick={() => onIr(d.fecha)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, padding: '9px 14px', borderRadius: 10,
            border: '1px solid #e0b252', background: '#fff6e0', color: '#6b4a00',
            fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer', textAlign: 'left',
          }}
        >
          {d.cantidad === 1 ? '1 pedido del bot' : `${d.cantidad} pedidos del bot`}
          {' para '}
          {d.fecha === hoy ? 'hoy' : `el ${fechaLarga(d.fecha).toLowerCase()}`}
          <span aria-hidden="true">›</span>
        </button>
      ))}
    </div>
  );
};

export default AvisoPedidosWeb;
