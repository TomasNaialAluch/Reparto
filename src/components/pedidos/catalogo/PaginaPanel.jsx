// Cuándo el bot de WhatsApp manda a la gente a la página de La Trinidad. Los dos arrancan apagados.
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../../firebase/config';
import { guardarPagina } from '../../../acciones/bot';
import { COLORES } from '../colores';
import { card } from './estilosCatalogo';
import { Interruptor, Nota } from './piezas';

const OPCIONES = [
  {
    clave: 'enlaceChat',
    titulo: 'Ofrecer el chat de la página si no entiende',
    detalle: 'Primero le pide que escriba todo en un mensaje. Si tampoco lo entiende, le pasa el link al chat. El pedido igual queda en la hoja del día para que lo vean.',
  },
  {
    clave: 'recomendarCuenta',
    titulo: 'Recomendar crear la cuenta',
    detalle: 'Lo dice al terminar un pedido o un pago, una vez por mes a cada cliente. No se lo dice a quien ya tiene cuenta.',
  },
];

const PaginaPanel = () => {
  const [config, setConfig] = useState(null); // null = cargando
  const [error, setError] = useState('');

  useEffect(() => onSnapshot(
    doc(db, 'pedidos_config', 'bot'),
    (s) => { setConfig(s.data() || {}); setError(''); },
    () => setError('No se pudo leer cómo está. Probá de nuevo.'),
  ), []);

  const cambiar = async (clave, valor) => {
    setError('');
    try {
      await guardarPagina({ [clave]: valor });
    } catch {
      setError('No se pudo guardar. Probá de nuevo.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Nota>Prendé cada uno recién cuando esa parte de la página esté publicada.</Nota>
      {error && <Nota tipo="error">{error}</Nota>}
      {OPCIONES.map(({ clave, titulo, detalle }) => {
        const activo = config?.[clave] === true;
        return (
          <div key={clave} style={card(activo ? '#28a745' : '#d3d9de')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, color: COLORES.texto, fontSize: '0.9rem' }}>{titulo}</div>
                <div style={{ fontSize: '0.8rem', color: COLORES.muted, marginTop: 2 }}>{detalle}</div>
              </div>
              <span style={{ fontSize: '0.82rem', color: COLORES.texto }}>{config ? (activo ? 'Prendido' : 'Apagado') : 'Cargando'}</span>
              <Interruptor activo={activo} deshabilitado={!config} etiqueta={titulo} onCambiar={(v) => cambiar(clave, v)} />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PaginaPanel;
