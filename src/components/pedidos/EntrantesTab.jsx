// "Entrantes": lo que los clientes mandaron por el chat de la web (pedidos, solicitudes de presupuesto
// y pases a una persona). Acá se atienden y se marcan como resueltos.
import { useMemo, useState } from 'react';
import { ORIGENES_CHAT, TIPOS_WEB, leerPedidoWeb } from '../../utils/pedidosWeb';
import { filtrarPorTexto, paginar } from '../../utils/paginar';
import { useHistorialPaginado } from '../../hooks/useHistorialPaginado';
import { confirmarPedido } from '../../hooks/usePedidos';
import { porConfirmar, aAviso } from '../../utils/avisos';
import { normalizarTelefonoAR } from '../../utils/whatsapp';
import { IconChat } from '../gestionSemanal/icons';
import { COLORES } from './colores';
import { BotonGhost, Eyebrow, Pill, VacioEstado } from './ui';
import { Buscador, FiltroChips, Paginador, Selector } from './ListaControles';

const cuandoEntro = (creada) => {
  const f = new Date(creada);
  return Number.isNaN(f.getTime()) ? '' : f.toLocaleString('es-AR', {
    weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
  });
};

const Tarjeta = ({ pedido, onResolver, onBorrar, onVisto }) => {
  const [confirmaBorrar, setConfirmaBorrar] = useState(false);
  const { tipo, motivo, renglones, nombre, telefono } = leerPedidoWeb(pedido);
  const estilo = TIPOS_WEB[tipo];
  const resuelto = pedido.estado === 'entregado';
  const numero = normalizarTelefonoAR(telefono);
  const nuevo = aAviso(pedido).estado === 'nueva';
  const sinConfirmar = porConfirmar(pedido);

  return (
    <article
      style={{
        background: '#fff', border: `1px solid ${COLORES.borde}`, borderLeft: `4px solid ${estilo.acento}`,
        borderRadius: 12, padding: '10px 12px', opacity: resuelto ? 0.6 : 1, minWidth: 0,
      }}
    >
      <Pill fondo={estilo.fondo} color={estilo.color}>{estilo.texto}</Pill>
      {sinConfirmar && <Pill fondo="#fef3c7" color="#92400e" style={{ marginLeft: 6 }}>por confirmar</Pill>}
      {nuevo && <Pill fondo="#b91c1c" color="#fff" style={{ marginLeft: 6 }}>NUEVO</Pill>}
      <div style={{ fontWeight: 800, color: COLORES.texto, marginTop: 6, wordBreak: 'break-word' }}>{nombre}</div>
      <div style={{ fontSize: '0.76rem', color: COLORES.muted }}>
        {[telefono, cuandoEntro(pedido.creada)].filter(Boolean).join(' · ')}
      </div>
      {motivo && <div style={{ fontSize: '0.8rem', color: '#92400e', marginTop: 4 }}>{motivo}</div>}
      <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0', fontSize: '0.92rem' }}>
        {renglones.map((r) => (
          <li key={r.id} style={{ padding: '4px 0', borderBottom: '1px solid var(--color-primary-soft)', wordBreak: 'break-word' }}>
            {r.texto}
          </li>
        ))}
      </ul>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {numero && !resuelto && (
          <BotonGhost
            onClick={() => { onVisto([pedido.id]); window.open(`https://wa.me/${numero.slice(1)}`, '_blank', 'noopener'); }}
            color="#1a5c2a"
            borde="#28a745"
          >
            Escribirle
          </BotonGhost>
        )}
        {nuevo && <BotonGhost onClick={() => onVisto([pedido.id])}>Ya lo vi</BotonGhost>}
        {sinConfirmar && (
          <BotonGhost onClick={() => confirmarPedido(pedido.id).catch(console.error)}>Confirmar pedido</BotonGhost>
        )}
        {!(sinConfirmar && tipo === 'pedido') && (
          <BotonGhost onClick={() => onResolver(pedido.id, !resuelto)}>
            {resuelto ? 'Reabrir' : tipo === 'pedido' ? 'Marcar entregado' : 'Ya lo atendí'}
          </BotonGhost>
        )}
        {confirmaBorrar ? (
          <>
            <span style={{ fontSize: '0.78rem', color: COLORES.muted }}>¿Borrar?</span>
            <BotonGhost onClick={() => onBorrar(pedido.id)} color="#8b1c26" borde="#dc3545">Sí</BotonGhost>
            <BotonGhost onClick={() => setConfirmaBorrar(false)}>No</BotonGhost>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmaBorrar(true)}
            style={{ marginLeft: 'auto', border: 'none', background: 'none', color: '#9ca3af', fontSize: '0.76rem', padding: 0 }}
          >
            borrar
          </button>
        )}
      </div>
    </article>
  );
};

const POR_PAGINA = 24;

const grilla = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10, alignItems: 'start' };

const PERIODOS = [
  { clave: '7', texto: 'Últimos 7 días' },
  { clave: '30', texto: 'Últimos 30 días' },
  { clave: '90', texto: 'Últimos 90 días' },
  { clave: '0', texto: 'Todo el historial' },
];

const textoDe = (p) => {
  const { nombre, telefono, motivo, renglones } = leerPedidoWeb(p);
  return [nombre, telefono, motivo, ...renglones.map((r) => r.texto)].join(' ');
};

const esResueltoDelChat = (p) => p.estado === 'entregado' && ORIGENES_CHAT.includes(p.origen);

const Grilla = ({ lista, onResolver, onBorrar, onVisto }) => (
  <div style={grilla}>
    {lista.map((p) => <Tarjeta key={p.id} pedido={p} onResolver={onResolver} onBorrar={onBorrar} onVisto={onVisto} />)}
  </div>
);

// Lo resuelto es un historial que puede ser enorme: no se baja hasta que alguien lo abre, y después de a lotes.
const Resueltos = ({ onResolver, onBorrar, onVisto }) => {
  const [abierto, setAbierto] = useState(false);
  const [periodo, setPeriodo] = useState('7');
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const historial = useHistorialPaginado({
    coleccion: 'pedidos', activo: abierto, dias: Number(periodo) || null, acepta: esResueltoDelChat,
  });

  const filtrados = useMemo(() => filtrarPorTexto(historial.items, busqueda, textoDe), [historial.items, busqueda]);
  const pag = paginar(filtrados, pagina, POR_PAGINA);

  // Reabrir o borrar lo saca del historial (pasa a Sin resolver o desaparece).
  const resolver = (id, resuelto) => Promise.resolve(onResolver(id, resuelto)).then(() => { if (!resuelto) historial.quitar(id); });
  const borrar = (id) => Promise.resolve(onBorrar(id)).then(() => historial.quitar(id));

  return (
    <div style={{ marginTop: 14 }}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        style={{ border: 'none', background: 'none', color: COLORES.muted, fontSize: '0.85rem', fontWeight: 600, padding: '6px 0', minHeight: 32, marginBottom: 8 }}
      >
        {abierto ? '▾' : '▸'} Ya resueltos (historial)
      </button>
      {abierto && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <Buscador valor={busqueda} onCambiar={(t) => { setBusqueda(t); setPagina(1); }} placeholder="Buscar por nombre, teléfono o producto" />
            <Selector etiqueta="Período" opciones={PERIODOS} valor={periodo} onCambiar={(v) => { setPeriodo(v); setPagina(1); }} />
          </div>
          {historial.error && <div style={{ color: '#8b1c26', fontSize: '0.85rem' }}>No se pudo cargar: {historial.error}</div>}
          {!historial.cargando && filtrados.length === 0 && !historial.error && (
            <div style={{ color: COLORES.muted, fontSize: '0.85rem', padding: '6px 0' }}>
              {historial.items.length ? 'Nada coincide con la búsqueda en lo cargado.' : 'No hay resueltos en este período.'}
            </div>
          )}
          <Grilla lista={pag.items} onResolver={resolver} onBorrar={borrar} onVisto={onVisto} />
          <Paginador datos={pag} onPagina={setPagina} singular="resuelto" plural="resueltos" />
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.82rem', color: COLORES.muted }}>
            {historial.cargando && <span>Cargando…</span>}
            {!historial.cargando && historial.hayMas && (
              <button type="button" className="pedidos-chip" onClick={historial.cargarMas}>
                Cargar más antiguos{busqueda.trim() ? ' y seguir buscando' : ''}
              </button>
            )}
            {!historial.cargando && !historial.hayMas && historial.items.length > 0 && <span>Esto es todo el período.</span>}
          </div>
        </>
      )}
    </div>
  );
};

const FILTROS_TIPO = [
  { clave: 'todos', texto: 'Todos' },
  { clave: 'nuevos', texto: 'Nuevos' },
  { clave: 'pedido', texto: 'Pedidos' },
  { clave: 'presupuesto', texto: 'Presupuestos' },
  { clave: 'atender', texto: 'Para atender' },
];

const EntrantesTab = ({ datos }) => {
  const { pendientes, loading, error, marcarResuelto, eliminar, marcarVisto } = datos;
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [pagina, setPagina] = useState(1);

  const contados = useMemo(() => {
    const c = { todos: pendientes.length, nuevos: 0, pedido: 0, presupuesto: 0, atender: 0 };
    pendientes.forEach((p) => {
      if (aAviso(p).estado === 'nueva') c.nuevos += 1;
      const { tipo } = leerPedidoWeb(p);
      if (c[tipo] != null) c[tipo] += 1;
    });
    return c;
  }, [pendientes]);

  const filtrados = useMemo(() => {
    const porTipo = filtro === 'todos' ? pendientes : pendientes.filter((p) => (
      filtro === 'nuevos' ? aAviso(p).estado === 'nueva' : leerPedidoWeb(p).tipo === filtro
    ));
    return filtrarPorTexto(porTipo, busqueda, textoDe);
  }, [pendientes, filtro, busqueda]);
  const pag = paginar(filtrados, pagina, POR_PAGINA);

  if (loading) return <div style={{ color: COLORES.muted, padding: 12 }}>Cargando…</div>;
  if (error) return <div style={{ color: '#8b1c26', padding: 12 }}>No se pudo cargar lo del chat: {error}</div>;

  return (
    <div>
      <Eyebrow style={{ marginBottom: 8 }}>Lo que entró por la web y WhatsApp · {pendientes.length} sin resolver</Eyebrow>
      {pendientes.length === 0 ? (
        <VacioEstado
          icono={<IconChat size={28} />}
          titulo="No hay nada sin resolver"
          detalle="Acá aparecen los pedidos y las solicitudes de presupuesto del chat."
        />
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10, alignItems: 'center' }}>
            <Buscador valor={busqueda} onCambiar={(t) => { setBusqueda(t); setPagina(1); }} placeholder="Buscar por nombre, teléfono o producto" />
            <FiltroChips
              opciones={FILTROS_TIPO.map((f) => ({ ...f, cantidad: contados[f.clave] }))}
              valor={filtro}
              onCambiar={(f) => { setFiltro(f); setPagina(1); }}
            />
          </div>
          {pag.total === 0 && <div style={{ color: COLORES.muted, fontSize: '0.88rem', padding: '8px 0' }}>Nada coincide con lo que buscaste.</div>}
          <Grilla lista={pag.items} onResolver={marcarResuelto} onBorrar={eliminar} onVisto={marcarVisto} />
          <Paginador datos={pag} onPagina={setPagina} singular="sin resolver" plural="sin resolver" />
        </>
      )}

      <Resueltos onResolver={marcarResuelto} onBorrar={eliminar} onVisto={marcarVisto} />
    </div>
  );
};

export default EntrantesTab;
