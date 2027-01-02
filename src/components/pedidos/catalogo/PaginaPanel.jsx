// Cuándo el bot manda a la gente a la página de La Trinidad y desde cuántos kilos toma los datos para un presupuesto.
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
    detalle: 'Primero le pide que escriba todo en un mensaje. Si tampoco lo entiende, le pasa el link al chat. El pedido igual queda en la hoja del día para que lo vean. También lo ofrece cuando le preguntan algo que no sabe.',
    porDefecto: true,
  },
  {
    clave: 'recomendarCuenta',
    titulo: 'Recomendar crear la cuenta',
    detalle: 'Lo dice al terminar un pedido o un pago, una vez por mes a cada cliente. No se lo dice a quien ya tiene cuenta.',
  },
];

const MINIMO_KG = 50; // igual que en functions/src/compradores.js

const MinimoKilos = ({ guardado, deshabilitado, onGuardar }) => {
  const [valor, setValor] = useState(null); // null = se muestra lo guardado
  const escrito = valor ?? String(guardado);
  const kilos = Number(escrito);
  const sirve = Number.isInteger(kilos) && kilos > 0 && kilos <= 100000;
  return (
    <form
      style={{ ...card('#2e7d4f'), display: 'flex', alignItems: 'center', gap: 12 }}
      onSubmit={async (e) => { e.preventDefault(); if (sirve && await onGuardar(kilos)) setValor(null); }}
    >
      <label htmlFor="minimo-presupuesto" style={{ flex: 1 }}>
        <span style={{ display: 'block', fontWeight: 600, color: COLORES.texto, fontSize: '0.9rem' }}>Desde cuántos kilos es una compra grande</span>
        <span style={{ display: 'block', fontSize: '0.8rem', color: COLORES.muted, marginTop: 2 }}>
          A quien no es cliente y pide desde esta cantidad, el bot le toma los datos y lo deja en Pedidos, Entrantes del bot, como presupuesto. También es el mínimo para vender carne vacuna y pollo.
        </span>
      </label>
      <input
        id="minimo-presupuesto" type="number" min="1" step="1" inputMode="numeric" value={escrito} disabled={deshabilitado}
        onChange={(e) => setValor(e.target.value)}
        style={{ width: 90, padding: '6px 8px', border: '1px solid #c9d3da', borderRadius: 4, textAlign: 'right' }}
      />
      <span style={{ fontSize: '0.85rem', color: COLORES.texto }}>kg</span>
      <button type="submit" className="pedidos-chip on" disabled={deshabilitado || !sirve || kilos === guardado}>Guardar</button>
    </form>
  );
};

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
      return true;
    } catch {
      setError('No se pudo guardar. Probá de nuevo.');
      return false;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Nota>Prendé cada uno recién cuando esa parte de la página esté publicada.</Nota>
      {error && <Nota tipo="error">{error}</Nota>}
      {OPCIONES.map(({ clave, titulo, detalle, porDefecto = false }) => {
        const activo = !!config && (config[clave] ?? porDefecto) === true;
        return (
          <div key={clave} style={card(activo ? '#2e7d4f' : '#d3d9de')}>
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
      <MinimoKilos
        guardado={Number(config?.minimoPresupuestoKg) || MINIMO_KG}
        deshabilitado={!config}
        onGuardar={(kg) => cambiar('minimoPresupuestoKg', kg)}
      />
    </div>
  );
};

export default PaginaPanel;
