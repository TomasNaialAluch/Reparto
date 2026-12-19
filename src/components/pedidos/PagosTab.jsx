// Pagos recibidos: las transferencias que los clientes informan por WhatsApp, con su comprobante.
// Todas entran "por confirmar": un administrador las compara con el banco y las confirma o rechaza.
// Confirmar no mueve ningún saldo (todavía).
import { useState } from 'react';
import { formatCurrency } from '../../utils/money';
import { ETIQUETAS, aviso, chip, tarjeta } from './estilos';

const ESTADOS = {
  por_confirmar: { texto: 'Por confirmar', etiqueta: ETIQUETAS.aviso, acento: '#f59e0b' },
  confirmado: { texto: 'Confirmado', etiqueta: ETIQUETAS.ok, acento: '#28a745' },
  rechazado: { texto: 'Rechazado', etiqueta: ETIQUETAS.error, acento: '#dc3545' },
};

const cuando = (iso) => (iso
  ? new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '');

const Dato = ({ titulo, children }) => (
  <div style={{ minWidth: 110 }}>
    <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#6c757d', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{titulo}</div>
    <div style={{ fontSize: '0.88rem', color: '#333' }}>{children}</div>
  </div>
);

const PagoCard = ({ pago, onConfirmar, onRechazar, onReabrir, urlComprobante }) => {
  const [accion, setAccion] = useState(null); // 'confirmar' | 'rechazar' esperando el segundo click
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState('');
  const estado = ESTADOS[pago.estado] || ESTADOS.por_confirmar;

  const correr = async (fn) => {
    setTrabajando(true);
    setError('');
    try {
      await fn(pago.id);
      setAccion(null);
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar el cambio.');
    } finally {
      setTrabajando(false);
    }
  };

  const verComprobante = async () => {
    setError('');
    try {
      const url = await urlComprobante(pago.comprobante.ruta);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.error(err);
      setError('No se pudo abrir el comprobante.');
    }
  };

  return (
    <div style={{ ...tarjeta, borderLeft: `4px solid ${estado.acento}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 800, color: '#333', flex: 1 }}>{pago.cliente || 'Sin identificar'}</div>
        {pago.posibleDuplicado && (
          <span style={ETIQUETAS.error} title="Hay otro pago del mismo cliente con el mismo monto y día">Posible duplicado</span>
        )}
        <span style={estado.etiqueta}>{estado.texto}</span>
      </div>

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 10 }}>
        <Dato titulo="Monto informado"><strong>{formatCurrency(pago.monto)}</strong></Dato>
        <Dato titulo="Recibido">{cuando(pago.creada)}</Dato>
        <Dato titulo="Teléfono de origen">{pago.telefono}</Dato>
        {pago.revisadoPor && <Dato titulo="Revisó">{pago.revisadoPor} · {cuando(pago.revisadoEn)}</Dato>}
      </div>

      {error && <div style={{ color: '#991b1b', fontSize: '0.85rem', fontWeight: 600, marginBottom: 6 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {pago.comprobante?.ruta && (
          <button type="button" style={chip()} onClick={verComprobante}>Ver comprobante</button>
        )}

        {pago.estado === 'por_confirmar' && !accion && (
          <>
            <button type="button" style={chip(true)} onClick={() => setAccion('confirmar')}>Confirmar</button>
            <button type="button" style={chip()} onClick={() => setAccion('rechazar')}>Rechazar</button>
          </>
        )}
        {pago.estado === 'por_confirmar' && accion && (
          <>
            <span style={{ fontSize: '0.85rem', color: '#333', fontWeight: 600 }}>
              {accion === 'confirmar'
                ? `¿Ya lo viste en el banco por ${formatCurrency(pago.monto)}?`
                : '¿Rechazar este pago?'}
            </span>
            <button
              type="button"
              style={chip(true)}
              disabled={trabajando}
              onClick={() => correr(accion === 'confirmar' ? onConfirmar : onRechazar)}
            >
              Sí, {accion === 'confirmar' ? 'confirmar' : 'rechazar'}
            </button>
            <button type="button" style={chip()} disabled={trabajando} onClick={() => setAccion(null)}>No</button>
          </>
        )}
        {pago.estado !== 'por_confirmar' && (
          <button type="button" style={chip()} disabled={trabajando} onClick={() => correr(onReabrir)}>
            Volver a "por confirmar"
          </button>
        )}
      </div>
    </div>
  );
};

const FILTROS = [
  ['por_confirmar', 'Por confirmar'],
  ['confirmado', 'Confirmados'],
  ['rechazado', 'Rechazados'],
  ['todos', 'Todos'],
];

const PagosTab = ({ datos }) => {
  const [filtro, setFiltro] = useState('por_confirmar');
  const { pagos, loading, error, confirmar, rechazar, reabrir, urlComprobante } = datos;
  const visibles = filtro === 'todos' ? pagos : pagos.filter((p) => p.estado === filtro);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={aviso}>
        Estos pagos los informan los clientes por WhatsApp con su comprobante. Compará cada uno con el banco antes de confirmar.
        Confirmar un pago no modifica ningún saldo.
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {FILTROS.map(([clave, texto]) => (
          <button key={clave} type="button" style={chip(filtro === clave)} onClick={() => setFiltro(clave)}>
            {texto}{clave !== 'todos' && ` (${pagos.filter((p) => p.estado === clave).length})`}
          </button>
        ))}
      </div>

      {error && <div style={{ color: '#8b1c26' }}>No se pudieron cargar los pagos: {error}</div>}
      {loading && <div style={{ color: '#6c757d' }}>Cargando…</div>}
      {!loading && visibles.length === 0 && <div style={{ color: '#6b7280' }}>No hay pagos en esta lista.</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {visibles.map((p) => (
          <PagoCard
            key={p.id}
            pago={p}
            onConfirmar={confirmar}
            onRechazar={rechazar}
            onReabrir={reabrir}
            urlComprobante={urlComprobante}
          />
        ))}
      </div>
    </div>
  );
};

export default PagosTab;
