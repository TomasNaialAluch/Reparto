// Pagos recibidos: las transferencias que los clientes informan por WhatsApp, con su comprobante.
// Todas entran "por confirmar": un administrador las compara con el banco y las confirma o rechaza.
// Confirmar no mueve ningún saldo (todavía).
import { useCallback, useMemo, useState } from 'react';
import { formatCurrency } from '../../utils/money';
import { filtrarPorTexto, paginar } from '../../utils/paginar';
import { COLECCION_PAGOS } from '../../hooks/usePagosRecibidos';
import { useHistorialPaginado } from '../../hooks/useHistorialPaginado';
import { ETIQUETAS, aviso, chip, tarjeta } from './estilos';
import { Buscador, FiltroChips, Paginador, Selector } from './ListaControles';

const ESTADOS = {
  por_confirmar: { texto: 'Por confirmar', etiqueta: ETIQUETAS.aviso, acento: '#b7892b' },
  confirmado: { texto: 'Confirmado', etiqueta: ETIQUETAS.ok, acento: '#2e7d4f' },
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
    <div style={{ ...tarjeta, borderLeft: `3px solid ${estado.acento}` }}>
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

const PERIODOS = [
  { clave: '7', texto: 'Últimos 7 días' },
  { clave: '30', texto: 'Últimos 30 días' },
  { clave: '90', texto: 'Últimos 90 días' },
  { clave: '0', texto: 'Todo el historial' },
];

const POR_PAGINA = 20;

const textoDe = (p) => `${p.cliente || ''} ${p.telefono || ''} ${p.monto ?? ''} ${p.revisadoPor || ''}`;

const PagosTab = ({ datos }) => {
  const [filtro, setFiltro] = useState('por_confirmar');
  const [periodo, setPeriodo] = useState('30');
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const { porConfirmar, totalPorConfirmar, loading, error, confirmar, rechazar, reabrir, urlComprobante } = datos;

  // Lo por confirmar viene en vivo; lo confirmado y lo rechazado es historial y se baja de a lotes.
  const enHistorial = filtro !== 'por_confirmar';
  const historial = useHistorialPaginado({
    coleccion: COLECCION_PAGOS,
    activo: enHistorial,
    dias: Number(periodo) || null,
    acepta: useCallback((p) => (filtro === 'todos' ? p.estado !== 'por_confirmar' : p.estado === filtro), [filtro]),
  });

  const base = enHistorial ? historial.items : porConfirmar;
  const filtrados = useMemo(() => filtrarPorTexto(base, busqueda, textoDe), [base, busqueda]);
  const pag = paginar(filtrados, pagina, POR_PAGINA);

  const reabrirDesdeHistorial = (id) => reabrir(id).then(() => historial.quitar(id));
  const reiniciar = (fn) => (v) => { fn(v); setPagina(1); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={aviso}>
        Estos pagos los informan los clientes por WhatsApp con su comprobante. Compará cada uno con el banco antes de confirmar.
        Confirmar un pago no modifica ningún saldo.
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Buscador valor={busqueda} onCambiar={reiniciar(setBusqueda)} placeholder="Buscar por cliente, teléfono o monto" />
        {enHistorial && <Selector etiqueta="Período" opciones={PERIODOS} valor={periodo} onCambiar={reiniciar(setPeriodo)} />}
      </div>
      <FiltroChips
        opciones={FILTROS.map(([clave, texto]) => ({ clave, texto, cantidad: clave === 'por_confirmar' ? totalPorConfirmar : undefined }))}
        valor={filtro}
        onCambiar={reiniciar(setFiltro)}
      />

      {totalPorConfirmar > porConfirmar.length && filtro === 'por_confirmar' && (
        <div style={{ fontSize: '0.82rem', color: '#6c757d' }}>
          Hay {totalPorConfirmar.toLocaleString('es-AR')} por confirmar; acá se muestran {porConfirmar.length.toLocaleString('es-AR')}. Al resolver, aparecen las que siguen.
        </div>
      )}
      {error && <div style={{ color: '#8b1c26' }}>No se pudieron cargar los pagos: {error}</div>}
      {historial.error && enHistorial && <div style={{ color: '#8b1c26' }}>No se pudo cargar el historial: {historial.error}</div>}
      {(enHistorial ? historial.cargando && historial.items.length === 0 : loading) && <div style={{ color: '#6c757d' }}>Cargando…</div>}
      {!(enHistorial ? historial.cargando : loading) && pag.total === 0 && (
        <div style={{ color: '#6b7280' }}>
          {enHistorial && historial.items.length ? 'Nada coincide con la búsqueda en lo cargado.' : 'No hay pagos en esta lista.'}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {pag.items.map((p) => (
          <PagoCard
            key={p.id}
            pago={p}
            onConfirmar={confirmar}
            onRechazar={rechazar}
            onReabrir={enHistorial ? reabrirDesdeHistorial : reabrir}
            urlComprobante={urlComprobante}
          />
        ))}
      </div>
      <Paginador datos={pag} onPagina={setPagina} singular="pago" plural="pagos" />

      {enHistorial && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.82rem', color: '#6c757d' }}>
          {historial.cargando && <span>Cargando…</span>}
          {!historial.cargando && historial.hayMas && (
            <button type="button" className="pedidos-chip" onClick={historial.cargarMas}>
              Cargar más antiguos{busqueda.trim() ? ' y seguir buscando' : ''}
            </button>
          )}
          {!historial.cargando && !historial.hayMas && historial.items.length > 0 && <span>Esto es todo el período.</span>}
        </div>
      )}
    </div>
  );
};

export default PagosTab;
