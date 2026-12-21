// "Entrantes": lo que los clientes mandaron por el chat de la web (pedidos, solicitudes de presupuesto
// y pases a una persona). Acá se atienden y se marcan como resueltos.
import { useState } from 'react';
import { TIPOS_WEB, leerPedidoWeb } from '../../utils/pedidosWeb';
import { confirmarPedido } from '../../hooks/usePedidos';
import { DIAS_RECIENTES, porConfirmar, aAviso } from '../../utils/avisos';
import { normalizarTelefonoAR } from '../../utils/whatsapp';
import { IconChat } from '../gestionSemanal/icons';
import { COLORES } from './colores';
import { BotonGhost, Eyebrow, Pill, VacioEstado } from './ui';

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

const POR_PAGINA = 30;
const botonVerMas = {
  marginTop: 10, border: `1px solid ${COLORES.borde}`, background: '#fff', borderRadius: 4, padding: '8px 14px',
  fontSize: '0.85rem', fontWeight: 600, color: COLORES.aceroOscuro, cursor: 'pointer',
};

const grilla = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10, alignItems: 'start' };

const EntrantesTab = ({ datos }) => {
  const { pendientes, resueltos, loading, error, marcarResuelto, eliminar, marcarVisto } = datos;
  const [verResueltos, setVerResueltos] = useState(false);
  // Los resueltos se dibujan de a POR_PAGINA: con cientos, la página no se traba.
  const [cuantos, setCuantos] = useState(POR_PAGINA);

  if (loading) return <div style={{ color: COLORES.muted, padding: 12 }}>Cargando…</div>;
  if (error) return <div style={{ color: '#8b1c26', padding: 12 }}>No se pudo cargar lo del chat: {error}</div>;

  const tarjetas = (lista) => (
    <div style={grilla}>
      {lista.map((p) => <Tarjeta key={p.id} pedido={p} onResolver={marcarResuelto} onBorrar={eliminar} onVisto={marcarVisto} />)}
    </div>
  );

  return (
    <div>
      <Eyebrow style={{ marginBottom: 8 }}>Lo que entró por la web y WhatsApp · {pendientes.length} sin resolver</Eyebrow>
      {pendientes.length === 0 ? (
        <VacioEstado
          icono={<IconChat size={28} />}
          titulo="No hay nada sin resolver"
          detalle="Acá aparecen los pedidos y las solicitudes de presupuesto del chat."
        />
      ) : tarjetas(pendientes)}

      {resueltos.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <button
            type="button"
            onClick={() => setVerResueltos((v) => !v)}
            style={{ border: 'none', background: 'none', color: COLORES.muted, fontSize: '0.85rem', fontWeight: 600, padding: '6px 0', minHeight: 32, marginBottom: 8 }}
          >
            {verResueltos ? '▾' : '▸'} Resueltos de los últimos {DIAS_RECIENTES} días ({resueltos.length})
          </button>
          {verResueltos && tarjetas(resueltos.slice(0, cuantos))}
          {verResueltos && resueltos.length > cuantos && (
            <button type="button" style={{ ...botonVerMas }} onClick={() => setCuantos((n) => n + POR_PAGINA)}>
              Ver {Math.min(POR_PAGINA, resueltos.length - cuantos)} más · quedan {resueltos.length - cuantos}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default EntrantesTab;
